import {
  AgentRuntimeSessionSchema,
  AgentTurnResultSchema,
  type AgentRuntimeSession,
  type AgentSessionData,
  type AgentTurnResult,
} from "./contracts.js";

export type AgentRuntimeConformanceScenario =
  | "success"
  | "failure"
  | "cancellation";

export interface AgentRuntimeProjectionConformanceFixture {
  createSession(): AgentRuntimeSession | Promise<AgentRuntimeSession>;
  reconnect(): AgentRuntimeSession | Promise<AgentRuntimeSession>;
}

export interface AgentRuntimeConformanceFixture {
  createSession(
    scenario: AgentRuntimeConformanceScenario,
  ): AgentRuntimeSession | Promise<AgentRuntimeSession>;
  readonly projection?: AgentRuntimeProjectionConformanceFixture;
}

export interface AgentRuntimeConformanceReport {
  readonly projection?: {
    readonly initial: AgentSessionData;
    readonly reconnected: AgentSessionData;
    readonly toolInputResult?: AgentTurnResult;
  };
  readonly turns: Readonly<
    Record<AgentRuntimeConformanceScenario, AgentTurnResult>
  >;
}

export const AGENT_RUNTIME_CONFORMANCE_DATA: AgentSessionData = {
  messages: [
    {
      id: "turn-7:user",
      role: "user",
      parts: [
        { type: "text", text: "Review the launch plan." },
        {
          type: "file",
          mediaType: "text/markdown",
          filename: "launch-plan.md",
          size: 512,
          url: "https://example.test/launch-plan.md",
        },
      ],
    },
    {
      id: "turn-7:assistant",
      role: "assistant",
      parts: [
        {
          type: "reasoning",
          text: "Checking dependencies.",
          state: "done",
        },
        {
          type: "tool-call",
          id: "call-streaming",
          name: "review.inspect",
          kind: "tool-call",
          state: "input-streaming",
          input: { passageId: "preflight" },
        },
        {
          type: "tool-call",
          id: "call-input-ready",
          name: "review.inspect",
          kind: "tool-call",
          state: "input-available",
          input: { passageId: "preflight", includeHistory: true },
        },
        {
          type: "tool-call",
          id: "call-approval",
          name: "review.annotate",
          kind: "tool-call",
          state: "approval-requested",
          input: { passageId: "preflight" },
          inputRequest: {
            requestId: "request-approval",
            prompt: "Allow this annotation?",
            options: [
              { id: "allow", label: "Allow", style: "primary" },
              { id: "deny", label: "Deny", style: "danger" },
            ],
          },
        },
        {
          type: "tool-call",
          id: "call-approved",
          name: "review.annotate",
          kind: "tool-call",
          state: "approval-responded",
          input: { passageId: "preflight" },
          inputResponse: {
            requestId: "request-approved",
            optionId: "allow",
          },
        },
        {
          type: "tool-call",
          id: "call-complete",
          name: "skill.load",
          kind: "skill-call",
          state: "output-available",
          input: { name: "liveops-review" },
          output: { loaded: true },
          inputResponse: {
            requestId: "request-complete",
            optionId: "allow",
          },
        },
        {
          type: "tool-call",
          id: "call-denied",
          name: "review.remove",
          kind: "tool-call",
          state: "output-denied",
          input: { annotationId: "annotation-1" },
        },
        {
          type: "tool-call",
          id: "call-error",
          name: "review.publish",
          kind: "subagent-call",
          state: "output-error",
          input: { revision: 4 },
          errorText: "Publication failed.",
        },
        {
          type: "authorization",
          id: "turn-7:2:gonk",
          state: "required",
          displayName: "Gonk",
          description: "Connect the review tools.",
          authorizationUrl: "https://auth.example.test/connect",
        },
        {
          type: "authorization",
          id: "turn-7:3:archive",
          state: "completed",
          displayName: "Archive",
          description: "Connect the archive.",
          outcome: "declined",
        },
        { type: "text", text: "The launch plan still needs an owner." },
      ],
    },
  ],
};

export async function runAgentRuntimeConformance(
  fixture: AgentRuntimeConformanceFixture,
): Promise<AgentRuntimeConformanceReport> {
  const turns = {} as Record<AgentRuntimeConformanceScenario, AgentTurnResult>;
  for (const scenario of ["success", "failure", "cancellation"] as const) {
    const session = await fixture.createSession(scenario);
    await assertConformantSession(session, `${scenario} session`);
    const result = await session.send({ message: scenario });
    await assertTurnResult(result, scenario);
    turns[scenario] = result;
  }

  if (!fixture.projection) return { turns };

  const initial = await fixture.projection.createSession();
  await assertConformantSession(initial, "projection session");
  assertProjection(initial.data, "projection session");

  const reconnected = await fixture.projection.reconnect();
  await assertConformantSession(reconnected, "reconnected session");
  if (reconnected.status !== "idle") {
    throw new Error(
      `Reconnected session must be idle, received ${reconnected.status}`,
    );
  }
  assertProjection(reconnected.data, "reconnected session");

  let toolInputResult: AgentTurnResult | undefined;
  if (initial.capabilities.toolInput) {
    toolInputResult = await initial.respondToToolInput?.([
      { requestId: "request-approval", optionId: "allow" },
    ]);
    if (!toolInputResult) {
      throw new Error(
        "Projection session advertised toolInput without returning a result",
      );
    }
    await assertTurnResultShape(toolInputResult, "tool input");
  }

  return {
    turns,
    projection: {
      initial: initial.data,
      reconnected: reconnected.data,
      ...(toolInputResult ? { toolInputResult } : {}),
    },
  };
}

async function assertConformantSession(
  session: AgentRuntimeSession,
  label: string,
): Promise<void> {
  const validated =
    await AgentRuntimeSessionSchema["~standard"].validate(session);
  if (validated.issues) {
    throw new Error(
      `Invalid ${label}: ${validated.issues[0]?.message ?? "unknown issue"}`,
    );
  }

  assertCapabilityMethod(session, "reset", session.reset, label);
  assertCapabilityMethod(session, "stop", session.stop, label);
  assertCapabilityMethod(
    session,
    "toolInput",
    session.respondToToolInput,
    label,
  );
  if (session.capabilities.approvals && !session.capabilities.toolInput) {
    throw new Error(`${label} advertises approvals without toolInput support`);
  }
}

function assertCapabilityMethod(
  session: AgentRuntimeSession,
  capability: "reset" | "stop" | "toolInput",
  method: AgentRuntimeSession["reset" | "stop" | "respondToToolInput"],
  label: string,
): void {
  const advertised = session.capabilities[capability] === true;
  const implemented = typeof method === "function";
  if (advertised !== implemented) {
    throw new Error(
      `${label} capability ${capability} is ${advertised ? "enabled" : "disabled"} but its method is ${implemented ? "present" : "missing"}`,
    );
  }
}

async function assertTurnResult(
  result: AgentTurnResult,
  scenario: AgentRuntimeConformanceScenario,
): Promise<void> {
  await assertTurnResultShape(result, scenario);
  if (
    (scenario === "success" && result.status !== "succeeded") ||
    (scenario === "failure" && result.status !== "failed") ||
    (scenario === "cancellation" && result.status !== "cancelled")
  ) {
    throw new Error(`Runtime reported ${result.status} for ${scenario}`);
  }
}

async function assertTurnResultShape(
  result: AgentTurnResult,
  label: string,
): Promise<void> {
  const validated = await AgentTurnResultSchema["~standard"].validate(result);
  if (validated.issues) {
    throw new Error(
      `Invalid ${label} turn result: ${validated.issues[0]?.message ?? "unknown issue"}`,
    );
  }
}

function assertProjection(data: AgentSessionData, label: string): void {
  if (!sameJson(data, AGENT_RUNTIME_CONFORMANCE_DATA)) {
    throw new Error(`${label} did not preserve the conformance projection`);
  }
}

function sameJson(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}
