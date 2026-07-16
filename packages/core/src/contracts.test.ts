import { describe, expect, it } from "vitest";

import {
  hasPendingApproval,
  isAgentSessionBusy,
  type AgentRuntimeSession,
} from "./contracts.js";

function session(
  overrides: Partial<AgentRuntimeSession> = {},
): AgentRuntimeSession {
  return {
    capabilities: {},
    data: { messages: [] },
    send: async () => undefined,
    status: "idle",
    ...overrides,
  };
}

describe("runtime-neutral session contracts", () => {
  it("detects pending approval without a runtime-specific message type", () => {
    expect(
      hasPendingApproval(
        session({
          data: {
            messages: [
              {
                id: "message-1",
                role: "assistant",
                parts: [
                  {
                    id: "tool-1",
                    name: "review.annotate",
                    state: "approval-requested",
                    type: "tool-call",
                  },
                ],
              },
            ],
          },
        }),
      ),
    ).toBe(true);
  });

  it("recognizes submitted and streaming work as busy", () => {
    expect(isAgentSessionBusy(session({ status: "submitted" }))).toBe(true);
    expect(isAgentSessionBusy(session({ status: "streaming" }))).toBe(true);
    expect(isAgentSessionBusy(session({ status: "idle" }))).toBe(false);
  });
});
