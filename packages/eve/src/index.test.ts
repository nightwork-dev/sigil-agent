import { describe, expect, it, vi } from "vitest";
import type { EveMessage, EveMessageData } from "eve/react";
import {
  AGENT_RUNTIME_CONFORMANCE_DATA,
  runAgentRuntimeConformance,
} from "@niwork/agent/conformance";

import {
  createEveRuntimeSession,
  mapEveMessage,
  resolveEveTurnResult,
  type EveRuntimeSessionSource,
} from "./index.js";

const eveConformanceData: EveMessageData = {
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
          type: "dynamic-tool",
          toolCallId: "call-streaming",
          toolName: "review.inspect",
          state: "input-streaming",
          input: { passageId: "preflight" },
          toolMetadata: {
            eve: { kind: "tool-call", name: "review.inspect" },
          },
        },
        {
          type: "dynamic-tool",
          toolCallId: "call-input-ready",
          toolName: "review.inspect",
          state: "input-available",
          input: { passageId: "preflight", includeHistory: true },
          toolMetadata: {
            eve: { kind: "tool-call", name: "review.inspect" },
          },
        },
        {
          type: "dynamic-tool",
          toolCallId: "call-approval",
          toolName: "mcp__gonk__review_annotate",
          state: "approval-requested",
          input: { passageId: "preflight" },
          approval: { id: "approval-1" },
          toolMetadata: {
            eve: {
              kind: "tool-call",
              name: "review.annotate",
              inputRequest: {
                requestId: "request-approval",
                prompt: "Allow this annotation?",
                display: "confirmation",
                options: [
                  { id: "allow", label: "Allow", style: "primary" },
                  { id: "deny", label: "Deny", style: "danger" },
                ],
              },
            },
          },
        },
        {
          type: "dynamic-tool",
          toolCallId: "call-approved",
          toolName: "review.annotate",
          state: "approval-responded",
          input: { passageId: "preflight" },
          approval: { id: "approval-approved", approved: true },
          toolMetadata: {
            eve: {
              kind: "tool-call",
              name: "review.annotate",
              inputResponse: {
                requestId: "request-approved",
                optionId: "allow",
              },
            },
          },
        },
        {
          type: "dynamic-tool",
          toolCallId: "call-complete",
          toolName: "load_skill",
          state: "output-available",
          input: { name: "liveops-review" },
          output: { loaded: true },
          toolMetadata: {
            eve: {
              kind: "load-skill",
              name: "skill.load",
              inputResponse: {
                requestId: "request-complete",
                optionId: "allow",
              },
            },
          },
        },
        {
          type: "dynamic-tool",
          toolCallId: "call-denied",
          toolName: "review.remove",
          state: "output-denied",
          input: { annotationId: "annotation-1" },
          approval: {
            id: "approval-denied",
            approved: false,
            reason: "User denied the mutation.",
          },
          toolMetadata: {
            eve: { kind: "tool-call", name: "review.remove" },
          },
        },
        {
          type: "dynamic-tool",
          toolCallId: "call-error",
          toolName: "review.publish",
          state: "output-error",
          input: { revision: 4 },
          errorText: "Publication failed.",
          toolMetadata: {
            eve: { kind: "subagent-call", name: "review.publish" },
          },
        },
        {
          type: "authorization",
          name: "gonk",
          state: "required",
          stepIndex: 2,
          turnId: "turn-7",
          displayName: "Gonk",
          description: "Connect the review tools.",
          authorization: {
            displayName: "Gonk",
            url: "https://auth.example.test/connect",
            userCode: "SECRET-CODE-NOT-IN-CORE",
          },
        },
        {
          type: "authorization",
          name: "archive",
          state: "completed",
          stepIndex: 3,
          turnId: "turn-7",
          displayName: "Archive",
          description: "Connect the archive.",
          outcome: "declined",
          reason: "User declined.",
        },
        { type: "text", text: "The launch plan still needs an owner." },
      ],
    },
  ],
};

function source(
  data: EveMessageData,
  execute: EveRuntimeSessionSource["execute"] = async () => ({
    finished: { status: "ready", error: undefined },
    cancelled: false,
  }),
): EveRuntimeSessionSource {
  return {
    data,
    error: null,
    status: "ready",
    execute,
    reset: vi.fn(),
    stop: vi.fn(),
  };
}

describe("Eve runtime translation", () => {
  it("maps Eve tool metadata into the runtime-neutral tool contract", () => {
    const message: EveMessage = {
      id: "message-1",
      role: "assistant",
      parts: [eveConformanceData.messages[1]!.parts[3]!],
    };

    expect(mapEveMessage(message).parts[0]).toEqual(
      AGENT_RUNTIME_CONFORMANCE_DATA.messages[1]!.parts[3],
    );
  });

  it("does not classify Eve's normally-resolved failed turn as success", () => {
    expect(
      resolveEveTurnResult(
        { status: "error", error: new Error("rate limited") },
        false,
      ),
    ).toEqual({
      status: "failed",
      error: { message: "rate limited" },
    });
    expect(
      resolveEveTurnResult({ status: "ready", error: undefined }, false),
    ).toEqual({ status: "succeeded" });
    expect(resolveEveTurnResult(null, true)).toEqual({ status: "cancelled" });
  });

  it("forwards serialized client context to Eve unchanged", async () => {
    const execute = vi.fn(async () => ({
      finished: { status: "ready" as const, error: undefined },
      cancelled: false,
    }));
    const session = createEveRuntimeSession(source({ messages: [] }, execute));
    const clientContext = JSON.stringify({
      route: "/review",
      selectionIds: ["passage-1"],
    });

    await session.send({ message: "Review this", clientContext });

    expect(execute).toHaveBeenCalledWith({
      message: "Review this",
      clientContext,
    });
  });

  it("passes the full shared conformance suite through the actual Eve adapter", async () => {
    const toolInputs: unknown[] = [];
    const report = await runAgentRuntimeConformance({
      createSession: (scenario) =>
        createEveRuntimeSession(
          source({ messages: [] }, async () =>
            scenario === "failure"
              ? {
                  finished: {
                    status: "error",
                    error: new Error("normally-resolved Eve failure"),
                  },
                  cancelled: false,
                }
              : scenario === "cancellation"
                ? { finished: null, cancelled: true }
                : {
                    finished: { status: "ready", error: undefined },
                    cancelled: false,
                  },
          ),
        ),
      projection: {
        createSession: () =>
          createEveRuntimeSession(
            source(eveConformanceData, async (input) => {
              toolInputs.push(input);
              return {
                finished: { status: "ready", error: undefined },
                cancelled: false,
              };
            }),
          ),
        reconnect: () =>
          createEveRuntimeSession(source(structuredClone(eveConformanceData))),
      },
    });

    expect(report).toMatchObject({
      turns: {
        success: { status: "succeeded" },
        failure: {
          status: "failed",
          error: { message: "normally-resolved Eve failure" },
        },
        cancellation: { status: "cancelled" },
      },
      projection: {
        initial: AGENT_RUNTIME_CONFORMANCE_DATA,
        reconnected: AGENT_RUNTIME_CONFORMANCE_DATA,
        toolInputResult: { status: "succeeded" },
      },
    });
    expect(toolInputs).toEqual([
      {
        inputResponses: [{ requestId: "request-approval", optionId: "allow" }],
      },
    ]);
    expect(JSON.stringify(report.projection)).not.toContain("SECRET-CODE");
    expect(JSON.stringify(report.projection)).not.toContain("User declined");
  });
});
