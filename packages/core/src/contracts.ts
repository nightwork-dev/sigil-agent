import type { ReactNode } from "react";

export type AgentSessionStatus = "idle" | "submitted" | "streaming" | "error";

export interface AgentTextPart {
  readonly type: "text";
  readonly text: string;
}

export interface AgentToolInputOption {
  readonly id: string;
  readonly label: string;
  readonly style?: "default" | "danger";
}

export interface AgentToolInputRequest {
  readonly requestId: string;
  readonly prompt: string;
  readonly options?: readonly AgentToolInputOption[];
}

export interface AgentToolInputResponse {
  readonly optionId?: string;
  readonly requestId: string;
  readonly text?: string;
}

export type AgentToolCallState =
  | "input-streaming"
  | "input-available"
  | "approval-requested"
  | "approval-responded"
  | "output-available"
  | "output-denied"
  | "output-error";

export interface AgentToolCallPart {
  readonly type: "tool-call";
  readonly id: string;
  readonly name: string;
  readonly kind?: string;
  readonly state: AgentToolCallState;
  readonly input?: unknown;
  readonly output?: unknown;
  readonly errorText?: string;
  readonly inputRequest?: AgentToolInputRequest;
  readonly inputResponse?: AgentToolInputResponse;
}

export type AgentAuthorizationState = "required" | "completed";

export interface AgentAuthorizationPart {
  readonly type: "authorization";
  readonly id: string;
  readonly state: AgentAuthorizationState;
  readonly displayName: string;
  readonly description: string;
  readonly outcome?: string;
  readonly authorizationUrl?: string;
}

export interface AgentCustomPart {
  readonly type: "custom";
  readonly name: string;
  readonly value: unknown;
}

export type AgentMessagePart =
  | AgentTextPart
  | AgentToolCallPart
  | AgentAuthorizationPart
  | AgentCustomPart;

export interface AgentMessage {
  readonly id: string;
  readonly role: "user" | "assistant" | "system";
  readonly parts: readonly AgentMessagePart[];
}

export interface AgentSessionData {
  readonly messages: readonly AgentMessage[];
}

export interface AgentSendInput {
  readonly message: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly clientContext?: unknown;
}

export interface AgentRuntimeCapabilities {
  readonly approvals?: boolean;
  readonly authorization?: boolean;
  readonly reset?: boolean;
  readonly streaming?: boolean;
  readonly toolInput?: boolean;
}

export interface AgentRuntimeSession {
  readonly capabilities: AgentRuntimeCapabilities;
  readonly data: AgentSessionData;
  readonly error?: Error;
  readonly status: AgentSessionStatus;
  send(input: AgentSendInput): Promise<void>;
  reset?(): void;
  respondToToolInput?(
    responses: readonly AgentToolInputResponse[],
  ): void | Promise<void>;
}

export interface AgentApprovalPresentation {
  readonly part: AgentToolCallPart;
  readonly allowOnce: () => void | Promise<void>;
  readonly deny: () => void | Promise<void>;
  readonly alwaysAllow?: () => void | Promise<void>;
}

export interface AgentThreadSummary {
  readonly id: string;
  readonly title: string;
  readonly updatedAt: string;
  readonly forkedFromThreadId?: string;
}

export interface AgentForkIntent {
  readonly sourceThreadId: string;
  readonly sourceRevision?: number;
}

export interface AgentThreadControls {
  readonly activeThreadId: string;
  readonly threads: readonly AgentThreadSummary[];
  createThread(): void | Promise<void>;
  forkActiveThread(intent?: AgentForkIntent): void | Promise<void>;
  selectThread(threadId: string): void | Promise<void>;
}

export interface AgentNavigationAction {
  readonly label: string;
  readonly render?: ReactNode;
  readonly run?: () => void;
}

export function hasPendingApproval(session: AgentRuntimeSession): boolean {
  return session.data.messages.some((message) =>
    message.parts.some(
      (part) =>
        part.type === "tool-call" && part.state === "approval-requested",
    ),
  );
}

export function isAgentSessionBusy(session: AgentRuntimeSession): boolean {
  return session.status === "submitted" || session.status === "streaming";
}
