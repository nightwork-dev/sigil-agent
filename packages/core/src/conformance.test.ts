import { describe, expect, it, vi } from "vitest";

import {
  AGENT_RUNTIME_CONFORMANCE_DATA,
  runAgentRuntimeConformance,
  type AgentRuntimeConformanceScenario,
} from "./conformance.js";
import type { AgentRuntimeSession, AgentSessionData } from "./contracts.js";

function turnSession(
  scenario: AgentRuntimeConformanceScenario,
): AgentRuntimeSession {
  return {
    capabilities: {},
    data: { messages: [] },
    status: "idle",
    send: async () =>
      scenario === "success"
        ? { status: "succeeded" }
        : scenario === "failure"
          ? { status: "failed", error: { message: "failed" } }
          : { status: "cancelled" },
  };
}

function projectionSession(
  data = AGENT_RUNTIME_CONFORMANCE_DATA,
): AgentRuntimeSession {
  return {
    capabilities: {
      approvals: true,
      authorization: true,
      reset: true,
      stop: true,
      streaming: true,
      toolInput: true,
    },
    data: structuredClone(data),
    status: "idle",
    send: async () => ({ status: "succeeded" }),
    reset: vi.fn(),
    stop: vi.fn(),
    respondToToolInput: async () => ({ status: "succeeded" }),
  };
}

describe("runtime adapter conformance", () => {
  it("covers turn outcomes, every supported message family, reconnect, and tool input", async () => {
    const report = await runAgentRuntimeConformance({
      createSession: turnSession,
      projection: {
        createSession: () => projectionSession(),
        reconnect: () => projectionSession(),
      },
    });

    expect(report.turns.success.status).toBe("succeeded");
    expect(report.turns.failure.status).toBe("failed");
    expect(report.turns.cancellation.status).toBe("cancelled");
    expect(report.projection).toEqual({
      initial: AGENT_RUNTIME_CONFORMANCE_DATA,
      reconnected: AGENT_RUNTIME_CONFORMANCE_DATA,
      toolInputResult: { status: "succeeded" },
    });
  });

  it("rejects capability flags whose runtime methods disagree", async () => {
    await expect(
      runAgentRuntimeConformance({
        createSession: (scenario) => ({
          ...turnSession(scenario),
          capabilities: { stop: true },
        }),
      }),
    ).rejects.toThrow(
      "success session capability stop is enabled but its method is missing",
    );

    await expect(
      runAgentRuntimeConformance({
        createSession: (scenario) => ({
          ...turnSession(scenario),
          reset: () => undefined,
        }),
      }),
    ).rejects.toThrow(
      "success session capability reset is disabled but its method is present",
    );
  });

  it("rejects approvals without a tool-input response path", async () => {
    await expect(
      runAgentRuntimeConformance({
        createSession: (scenario) => ({
          ...turnSession(scenario),
          capabilities: { approvals: true },
        }),
      }),
    ).rejects.toThrow(
      "success session advertises approvals without toolInput support",
    );
  });

  it("rejects reconnect projections that lose message and call provenance", async () => {
    const reconnected: AgentSessionData = {
      messages: AGENT_RUNTIME_CONFORMANCE_DATA.messages.map((message) => ({
        ...message,
        parts: message.parts.map((part) =>
          part.type === "tool-call" && part.id === "call-streaming"
            ? { ...part, id: "different-call" }
            : part,
        ),
      })),
    };

    await expect(
      runAgentRuntimeConformance({
        createSession: turnSession,
        projection: {
          createSession: () => projectionSession(),
          reconnect: () => projectionSession(reconnected),
        },
      }),
    ).rejects.toThrow(
      "reconnected session did not preserve the conformance projection",
    );
  });
});
