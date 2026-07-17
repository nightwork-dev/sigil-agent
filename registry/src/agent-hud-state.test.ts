import { describe, expect, it } from "vitest";

import {
  formatAttentionLabel,
  type AgentRuntimeSession,
} from "@niwork/agent";
import {
  getAgentHudApprovalActions,
  getAgentHudForkIntent,
  getAgentHudPanelDescription,
  getAgentHudStatusLabel,
  getAgentHudTriggerLabel,
  getAgentHudTriggerState,
  shouldClearAgentComposer,
} from "./agent-hud-state.js";

function runtime(
  overrides: Partial<AgentRuntimeSession> = {},
): AgentRuntimeSession {
  return {
    capabilities: {},
    data: { messages: [] },
    send: async () => ({ status: "succeeded" }),
    status: "idle",
    ...overrides,
  };
}

describe("agent HUD state", () => {
  it("prioritizes approval over busy", () => {
    const session = runtime({
      status: "streaming",
      data: {
        messages: [
          {
            id: "assistant-1",
            role: "assistant",
            parts: [
              {
                type: "tool-call",
                id: "call-1",
                name: "review.annotate",
                state: "approval-requested",
              },
            ],
          },
        ],
      },
    });

    expect(getAgentHudTriggerState(session)).toBe("approval");
    expect(getAgentHudTriggerState(runtime({ status: "streaming" }))).toBe(
      "busy",
    );
    expect(getAgentHudTriggerState(runtime())).toBe("idle");
  });

  it("formats attention fallback and additional selections", () => {
    const attention = {
        application: "test",
        route: "/studio",
        selection: { kind: "node", id: "budget", label: "Budget" },
        selections: [
          { kind: "node", id: "budget", label: "Budget" },
          { kind: "node", id: "income", label: "Income" },
          { kind: "node", id: "cost", label: "Cost" },
        ],
      };

    expect(formatAttentionLabel(null)).toBe("this workspace");
    expect(formatAttentionLabel(attention)).toBe("Budget +2");
    expect(getAgentHudTriggerLabel(runtime(), attention)).toBe(
      "Ask about Budget +2",
    );
    expect(
      getAgentHudTriggerLabel(runtime({ status: "streaming" }), attention),
    ).toBe("Working on Budget +2");
    expect(getAgentHudPanelDescription(attention)).toBe("Context: Budget +2");
    expect(getAgentHudStatusLabel("submitted")).toBe("waiting");
  });

  it("clears composer state only after an explicit successful result", () => {
    expect(shouldClearAgentComposer({ status: "succeeded" })).toBe(true);
    expect(
      shouldClearAgentComposer({
        status: "failed",
        error: { message: "rate limited" },
      }),
    ).toBe(false);
    expect(shouldClearAgentComposer({ status: "cancelled" })).toBe(false);
  });

  it("describes approvals, always allow, and fork intent at the neutral seam", () => {
    const approval = {
      allowOnce: () => undefined,
      alwaysAllow: () => undefined,
      deny: () => undefined,
      part: {
        id: "tool-1",
        name: "review.annotate",
        state: "approval-requested",
        type: "tool-call",
      },
    } as const;

    expect(getAgentHudApprovalActions(approval)).toEqual([
      "Allow once",
      "Always allow",
      "Deny",
    ]);
    expect(
      getAgentHudApprovalActions({ ...approval, alwaysAllow: undefined }),
    ).toEqual(["Allow once", "Deny"]);
    expect(getAgentHudForkIntent("thread-1")).toEqual({
      sourceThreadId: "thread-1",
    });
    expect(getAgentHudForkIntent("thread-1", 7)).toEqual({
      sourceRevision: 7,
      sourceThreadId: "thread-1",
    });
  });
});
