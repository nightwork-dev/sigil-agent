import { describe, expect, it } from "vitest";
import type { EveMessage } from "eve/react";

import { mapEveMessage } from "./index.js";

describe("Eve runtime translation", () => {
  it("maps Eve tool metadata into the runtime-neutral tool contract", () => {
    const message: EveMessage = {
      id: "message-1",
      role: "assistant",
      parts: [
        {
          type: "dynamic-tool",
          toolCallId: "call-1",
          toolName: "mcp__gonk__review_annotate",
          state: "approval-requested",
          input: { passageId: "preflight" },
          approval: { id: "approval-1" },
          toolMetadata: {
            eve: {
              kind: "tool-call",
              name: "review.annotate",
              inputRequest: {
                requestId: "request-1",
                prompt: "Allow annotation?",
                options: [
                  { id: "allow", label: "Allow" },
                  { id: "deny", label: "Deny", style: "danger" },
                ],
              },
            },
          },
        },
      ],
    };

    expect(mapEveMessage(message)).toEqual({
      id: "message-1",
      role: "assistant",
      parts: [
        {
          type: "tool-call",
          id: "call-1",
          name: "review.annotate",
          kind: "tool-call",
          state: "approval-requested",
          input: { passageId: "preflight" },
          inputRequest: {
            requestId: "request-1",
            prompt: "Allow annotation?",
            options: [
              { id: "allow", label: "Allow" },
              { id: "deny", label: "Deny", style: "danger" },
            ],
          },
        },
      ],
    });
  });
});
