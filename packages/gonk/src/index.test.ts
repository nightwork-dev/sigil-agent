import type { ApprovalRequest } from "@gonk/tool-registry/security";
import { describe, expect, it } from "vitest";

import { createAgentApprovalProvider } from "./index.js";

const request = {
  principal: {
    id: "service:sigil-chat",
    kind: "service",
    identity: {
      issuer: "sigil:test",
      subject: "agent",
      method: "service-token",
    },
    roles: ["agent"],
    scopes: [],
  },
  tool: { name: "review.annotate" },
  input: { passageId: "preflight" },
  resource: { kind: "tool", target: "review.annotate" },
  approval: { tier: "write", override: false },
} as unknown as ApprovalRequest;

describe("Gonk approval integration", () => {
  it("turns Ask into Gonk's structured approval-required outcome", async () => {
    const provider = createAgentApprovalProvider({
      decide: () => "ask",
      requestId: () => "approval-1",
    });

    await expect(provider.decide(request)).resolves.toEqual({
      outcome: "required",
      reason: "The host requires explicit user approval for this tool call.",
      approvalRequestId: "approval-1",
    });
  });

  it("keeps Always Allow as host consent rather than identity policy", async () => {
    const provider = createAgentApprovalProvider({ decide: () => "allow" });

    await expect(provider.decide(request)).resolves.toMatchObject({
      outcome: "approved",
    });
  });
});
