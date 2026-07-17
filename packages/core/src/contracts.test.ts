import { describe, expect, it } from "vitest";

import {
  AgentAuthorizationPartSchema,
  AgentMessageSchema,
  AgentRuntimeCapabilitiesSchema,
  AgentRuntimeSessionSchema,
  AgentSendInputSchema,
  AgentToolCallPartSchema,
  AgentTurnResultSchema,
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
    send: async () => ({ status: "succeeded" }),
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

  it("validates neutral messages and closed turn outcomes at runtime boundaries", async () => {
    const message = await AgentMessageSchema["~standard"].validate({
      id: "message-1",
      role: "assistant",
      parts: [{ type: "text", text: "Done" }],
    });
    const invalidResult = await AgentTurnResultSchema["~standard"].validate({
      status: "maybe",
    });

    expect(message.issues).toBeUndefined();
    expect(invalidResult.issues?.[0]?.path).toEqual(["status"]);
  });

  it("validates every public message-part boundary instead of trusting the type tag", async () => {
    const malformedTool = await AgentToolCallPartSchema["~standard"].validate({
      type: "tool-call",
      id: "call-1",
      name: "review.annotate",
      state: "invented-state",
    });
    const malformedAuthorization = await AgentAuthorizationPartSchema[
      "~standard"
    ].validate({
      type: "authorization",
      id: "auth-1",
      state: "completed",
      displayName: "Gonk",
      description: "Connection",
      outcome: "maybe",
    });
    const malformedMessage = await AgentMessageSchema["~standard"].validate({
      id: "message-1",
      role: "assistant",
      parts: [{ type: "text" }],
    });

    expect(malformedTool.issues?.[0]?.path).toEqual(["state"]);
    expect(malformedAuthorization.issues?.[0]?.path).toEqual(["outcome"]);
    expect(malformedMessage.issues?.[0]?.path).toEqual(["parts", 0, "text"]);
  });

  it("accepts only serialized client context at the runtime boundary", async () => {
    const serialized = await AgentSendInputSchema["~standard"].validate({
      message: "Review this",
      clientContext: JSON.stringify({ selectionIds: ["passage-1"] }),
    });
    const object = await AgentSendInputSchema["~standard"].validate({
      message: "Review this",
      clientContext: { selectionIds: ["passage-1"] },
    });

    expect(serialized.issues).toBeUndefined();
    expect(object.issues?.[0]?.path).toEqual(["clientContext"]);
  });

  it("rejects unknown runtime capabilities and invalid session methods", async () => {
    const capabilities = await AgentRuntimeCapabilitiesSchema[
      "~standard"
    ].validate({ streaming: true, teleport: true });
    const invalidSession = await AgentRuntimeSessionSchema[
      "~standard"
    ].validate({
      capabilities: {},
      data: { messages: [] },
      send: "not-a-function",
      status: "idle",
    });

    expect(capabilities.issues?.[0]?.path).toEqual(["teleport"]);
    expect(invalidSession.issues?.[0]?.path).toEqual(["send"]);
  });

  it("keeps turn results closed against extra provider fields", async () => {
    const result = await AgentTurnResultSchema["~standard"].validate({
      status: "succeeded",
      providerStatus: "ready",
    });

    expect(result.issues).toBeDefined();
  });

  it("rejects provider fields at every closed message and send boundary", async () => {
    const textMessage = await AgentMessageSchema["~standard"].validate({
      id: "message-1",
      role: "assistant",
      parts: [{ type: "text", text: "Done", providerSecret: "secret" }],
      providerSecret: "secret",
    });
    const toolCall = await AgentToolCallPartSchema["~standard"].validate({
      type: "tool-call",
      id: "call-1",
      name: "review.annotate",
      state: "input-available",
      providerSecret: "secret",
    });
    const authorization = await AgentAuthorizationPartSchema[
      "~standard"
    ].validate({
      type: "authorization",
      id: "auth-1",
      state: "required",
      displayName: "Gonk",
      description: "Connection",
      providerSecret: "secret",
    });
    const sendInput = await AgentSendInputSchema["~standard"].validate({
      message: "Review this",
      providerSecret: "secret",
    });

    expect(textMessage.issues).toBeDefined();
    expect(toolCall.issues).toBeDefined();
    expect(authorization.issues).toBeDefined();
    expect(sendInput.issues).toBeDefined();
  });
});
