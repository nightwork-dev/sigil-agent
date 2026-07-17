import type { QueryClient, QueryKey } from "@tanstack/react-query";
import {
  createReactQueryOutcomeDispatcher,
  type AgentOutcomeReconciliationHandler,
} from "@sigil/agent-react-query";
import {
  AgentDomainOutcomeSchema,
  type AgentApprovalPresentation,
  type AgentDomainOutcome,
  type AgentMessage,
  type AgentRuntimeSession,
  type AgentSessionStatus,
  type AgentThreadControls,
  type AgentThreadSummary,
  type AgentToolCallPart,
  type AgentTurnResult,
  type AttentionActivityEvent,
  type AttentionContext,
} from "@sigil/agent";

export interface ReferenceIssue {
  readonly id: string;
  readonly title: string;
  readonly revision: number;
  readonly budget: number;
  readonly status: "draft" | "approved";
}

interface ReferenceThread extends AgentThreadSummary {
  readonly messages: readonly AgentMessage[];
  readonly status: AgentSessionStatus;
  readonly revision: number;
}

interface PendingTurn {
  readonly threadId: string;
  readonly resolve: (result: AgentTurnResult) => void;
  readonly timer: ReturnType<typeof setTimeout>;
}

export interface ReferenceSnapshot {
  readonly activeThreadId: string;
  readonly alwaysAllowedTools: readonly string[];
  readonly attention: AttentionContext;
  readonly issue: ReferenceIssue;
  readonly threads: readonly ReferenceThread[];
}

const ISSUE_QUERY_KEY = ["reference-host", "issue", "budget"] as const;
const APPROVAL_TOOL_NAME = "budget.update";

export function getReferenceIssueQueryKey(): QueryKey {
  return ISSUE_QUERY_KEY;
}

export function createReferenceQueryClient(queryClient: QueryClient) {
  queryClient.setQueryData(ISSUE_QUERY_KEY, createInitialIssue());
  return queryClient;
}

export class ReferenceAgentHost {
  private activeThreadId = "session-1";
  private alwaysAllowedTools = new Set<string>();
  private issue = createInitialIssue();
  private listeners = new Set<() => void>();
  private pendingTurn: PendingTurn | null = null;
  private snapshot: ReferenceSnapshot | null = null;
  private threads: ReferenceThread[] = [
    {
      id: "session-1",
      title: "Budget review",
      updatedAt: new Date(0).toISOString(),
      messages: [
        assistantMessage("msg-welcome", "Ready to review the selected budget."),
      ],
      revision: 1,
      status: "idle",
    },
  ];

  private readonly dispatcher;

  constructor(private readonly queryClient: QueryClient) {
    createReferenceQueryClient(queryClient);
    this.dispatcher = createReactQueryOutcomeDispatcher({
      duplicateKindPolicy: "reject",
      handlers: [createIssueOutcomeHandler(ISSUE_QUERY_KEY)],
      queryClient,
      unhandledOutcomePolicy: "reject",
    });
  }

  getSnapshot(): ReferenceSnapshot {
    return (this.snapshot ??= {
      activeThreadId: this.activeThreadId,
      alwaysAllowedTools: [...this.alwaysAllowedTools].sort(),
      attention: this.createAttention(),
      issue: this.issue,
      threads: this.threads,
    });
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getRuntimeSession = (): AgentRuntimeSession => {
    const thread = this.activeThread();
    return {
      capabilities: {
        approvals: true,
        reset: true,
        stop: true,
        streaming: true,
      },
      data: { messages: thread.messages },
      status: thread.status,
      send: (input) => this.send(input.message),
      reset: () => this.resetThread(),
      stop: () => this.stop(),
    };
  };

  getThreadControls = (): AgentThreadControls => ({
    activeThreadId: this.activeThreadId,
    threads: this.threads,
    createThread: () => this.createThread(),
    forkActiveThread: (intent) => this.forkActiveThread(intent?.sourceRevision),
    selectThread: (threadId) => this.selectThread(threadId),
  });

  getApprovals(): readonly AgentApprovalPresentation[] {
    return this.activeThread().messages.flatMap((message) =>
      message.parts.flatMap((part) => {
        if (part.type !== "tool-call" || part.state !== "approval-requested")
          return [];
        return [
          {
            part,
            allowOnce: () => this.resolveApproval(part, false),
            alwaysAllow: () => this.resolveApproval(part, true),
            deny: () => this.denyApproval(part),
          },
        ];
      }),
    );
  }

  createThread(): void {
    const id = `session-${this.threads.length + 1}`;
    this.threads = [
      ...this.threads,
      {
        id,
        title: `New session ${this.threads.length + 1}`,
        updatedAt: timestamp(this.threads.length + 1),
        messages: [assistantMessage(`${id}-hello`, "Started a clean session.")],
        revision: 1,
        status: "idle",
      },
    ];
    this.activeThreadId = id;
    this.emit();
  }

  forkActiveThread(sourceRevision?: number): void {
    const source = this.activeThread();
    const id = `session-${this.threads.length + 1}`;
    this.threads = [
      ...this.threads,
      {
        ...source,
        id,
        title: `${source.title} fork`,
        forkedFromThreadId: source.id,
        updatedAt: timestamp(this.threads.length + 1),
        messages: [
          ...source.messages,
          systemMessage(
            `${id}-fork`,
            `Forked from ${source.id}${
              sourceRevision === undefined ? "" : ` at revision ${sourceRevision}`
            }.`,
          ),
        ],
      },
    ];
    this.activeThreadId = id;
    this.emit();
  }

  selectThread(threadId: string): void {
    if (!this.threads.some((thread) => thread.id === threadId)) {
      throw new Error(`Unknown reference session: ${threadId}`);
    }
    this.activeThreadId = threadId;
    this.emit();
  }

  reconnect(): void {
    this.pendingTurn = null;
    this.updateActiveThread((thread) => ({
      ...thread,
      status: "idle",
      messages: [
        ...thread.messages,
        systemMessage(`${thread.id}-reconnect-${thread.revision}`, "Reconnected to the runtime."),
      ],
      revision: thread.revision + 1,
    }));
  }

  async send(message: string): Promise<AgentTurnResult> {
    const trimmed = message.trim();
    if (!trimmed) return { status: "failed", error: { message: "Empty message" } };

    const threadId = this.activeThreadId;
    this.updateActiveThread((thread) => ({
      ...thread,
      status: "submitted",
      messages: [...thread.messages, userMessage(`${thread.id}-user-${thread.revision}`, trimmed)],
      revision: thread.revision + 1,
    }));

    if (trimmed.toLowerCase().includes("long")) {
      return this.startLongTurn(threadId);
    }

    if (this.needsBudgetTool(trimmed)) {
      if (this.alwaysAllowedTools.has(APPROVAL_TOOL_NAME)) {
        await this.applyBudgetUpdate("always-allowed");
        return { status: "succeeded" };
      }
      this.requestApproval();
      return { status: "succeeded" };
    }

    this.updateActiveThread((thread) => ({
      ...thread,
      status: "idle",
      messages: [
        ...thread.messages,
        assistantMessage(
          `${thread.id}-assistant-${thread.revision}`,
          `I can see ${this.issue.title} at revision ${this.issue.revision}.`,
        ),
      ],
      revision: thread.revision + 1,
    }));
    return { status: "succeeded" };
  }

  stop(): void {
    if (!this.pendingTurn) return;
    const pending = this.pendingTurn;
    clearTimeout(pending.timer);
    this.pendingTurn = null;
    this.updateThread(pending.threadId, (thread) => ({
      ...thread,
      status: "idle",
      messages: [
        ...thread.messages,
        assistantMessage(`${thread.id}-cancelled-${thread.revision}`, "Cancelled the in-flight turn."),
      ],
      revision: thread.revision + 1,
    }));
    pending.resolve({ status: "cancelled" });
  }

  private startLongTurn(threadId: string): Promise<AgentTurnResult> {
    this.updateThread(threadId, (thread) => ({
      ...thread,
      status: "streaming",
      messages: [
        ...thread.messages,
        {
          id: `${thread.id}-long-${thread.revision}`,
          role: "assistant",
          parts: [{ type: "reasoning", text: "Auditing dependent work...", state: "streaming" }],
        },
      ],
      revision: thread.revision + 1,
    }));
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pendingTurn = null;
        this.updateThread(threadId, (thread) => ({
          ...thread,
          status: "idle",
          messages: [
            ...thread.messages,
            assistantMessage(`${thread.id}-long-done-${thread.revision}`, "Long audit complete."),
          ],
          revision: thread.revision + 1,
        }));
        resolve({ status: "succeeded" });
      }, 30_000);
      this.pendingTurn = { resolve, threadId, timer };
    });
  }

  private requestApproval(): void {
    this.updateActiveThread((thread) => ({
      ...thread,
      status: "idle",
      messages: [
        ...thread.messages,
        {
          id: `${thread.id}-approval-${thread.revision}`,
          role: "assistant",
          parts: [
            {
              type: "tool-call",
              id: `approval-${thread.revision}`,
              name: APPROVAL_TOOL_NAME,
              kind: "tool-call",
              state: "approval-requested",
              input: { issueId: this.issue.id, nextBudget: this.issue.budget + 500 },
            },
          ],
        },
      ],
      revision: thread.revision + 1,
    }));
  }

  private async resolveApproval(
    part: AgentToolCallPart,
    alwaysAllow: boolean,
  ): Promise<void> {
    if (alwaysAllow) this.alwaysAllowedTools.add(part.name);
    this.markTool(part.id, "approval-responded");
    await this.applyBudgetUpdate(alwaysAllow ? "always-allow" : "allow-once");
  }

  private denyApproval(part: AgentToolCallPart): void {
    this.markTool(part.id, "output-denied");
    this.updateActiveThread((thread) => ({
      ...thread,
      messages: [
        ...thread.messages,
        assistantMessage(`${thread.id}-denied-${thread.revision}`, "Denied budget update."),
      ],
      revision: thread.revision + 1,
    }));
  }

  private async applyBudgetUpdate(operation: string): Promise<void> {
    const nextIssue: ReferenceIssue = {
      ...this.issue,
      budget: this.issue.budget + 500,
      revision: this.issue.revision + 1,
      status: "approved",
    };
    const outcome: AgentDomainOutcome = {
      id: `issue-${nextIssue.revision}-${operation}`,
      kind: "reference.issue.updated",
      operation,
      resource: {
        kind: "reference.issue",
        id: nextIssue.id,
        revision: nextIssue.revision,
      },
      changedIds: [nextIssue.id],
    };
    this.issue = nextIssue;
    await this.dispatcher.dispatch(outcome);
    this.updateActiveThread((thread) => ({
      ...thread,
      status: "idle",
      messages: [
        ...thread.messages,
        assistantMessage(
          `${thread.id}-outcome-${thread.revision}`,
          `Reconciled ${nextIssue.title} to revision ${nextIssue.revision}.`,
        ),
      ],
      revision: thread.revision + 1,
    }));
  }

  private markTool(
    toolCallId: string,
    state: AgentToolCallPart["state"],
  ): void {
    this.updateActiveThread((thread) => ({
      ...thread,
      messages: thread.messages.map((message) => ({
        ...message,
        parts: message.parts.map((part) =>
          part.type === "tool-call" && part.id === toolCallId
            ? { ...part, state }
            : part,
        ),
      })),
    }));
  }

  private needsBudgetTool(message: string): boolean {
    const lower = message.toLowerCase();
    return lower.includes("budget") || lower.includes("approve");
  }

  private resetThread(): void {
    this.updateActiveThread((thread) => ({
      ...thread,
      messages: [assistantMessage(`${thread.id}-reset`, "Session reset.")],
      revision: thread.revision + 1,
      status: "idle",
    }));
  }

  private createAttention(): AttentionContext {
    const activity: AttentionActivityEvent = {
      action: "select",
      target: {
        kind: "issue",
        id: this.issue.id,
        label: this.issue.title,
      },
      timestamp: this.issue.revision,
      summary: `Revision ${this.issue.revision}`,
    };
    return {
      application: "sigil-agent-tanstack-reference",
      route: "/",
      workspace: {
        kind: "example",
        id: "tanstack-reference-host",
        label: "TanStack reference host",
        revision: this.issue.revision,
      },
      selection: {
        kind: "issue",
        id: this.issue.id,
        label: this.issue.title,
        detail: {
          budget: String(this.issue.budget),
          status: this.issue.status,
        },
      },
      selections: [
        { kind: "issue", id: this.issue.id, label: this.issue.title },
        { kind: "session", id: this.activeThreadId, label: this.activeThread().title },
      ],
      history: [activity],
    };
  }

  private activeThread(): ReferenceThread {
    const thread = this.threads.find((candidate) => candidate.id === this.activeThreadId);
    if (!thread) throw new Error(`Missing active session: ${this.activeThreadId}`);
    return thread;
  }

  private updateActiveThread(update: (thread: ReferenceThread) => ReferenceThread): void {
    this.updateThread(this.activeThreadId, update);
  }

  private updateThread(
    threadId: string,
    update: (thread: ReferenceThread) => ReferenceThread,
  ): void {
    this.threads = this.threads.map((thread) =>
      thread.id === threadId ? update(thread) : thread,
    );
    this.emit();
  }

  private emit(): void {
    this.snapshot = null;
    for (const listener of this.listeners) listener();
  }
}

function createIssueOutcomeHandler(
  queryKey: QueryKey,
): AgentOutcomeReconciliationHandler {
  return {
    kind: "reference.issue.updated",
    schema: AgentDomainOutcomeSchema,
    reconcile(outcome, context) {
      context.replaceIfNewer<ReferenceIssue>({
        queryKey,
        revision: outcome.resource.revision ?? 0,
        readRevision: (current) => current.revision,
        update: (current) => {
          if (!current) return current;
          return {
            ...current,
            budget: current.budget + 500,
            revision: outcome.resource.revision ?? current.revision,
            status: "approved",
          };
        },
      });
    },
  };
}

function createInitialIssue(): ReferenceIssue {
  return {
    id: "budget",
    title: "Budget",
    revision: 1,
    budget: 12_000,
    status: "draft",
  };
}

function assistantMessage(id: string, text: string): AgentMessage {
  return { id, role: "assistant", parts: [{ type: "text", text }] };
}

function userMessage(id: string, text: string): AgentMessage {
  return { id, role: "user", parts: [{ type: "text", text }] };
}

function systemMessage(id: string, text: string): AgentMessage {
  return { id, role: "system", parts: [{ type: "text", text }] };
}

function timestamp(index: number): string {
  return new Date(index * 1000).toISOString();
}
