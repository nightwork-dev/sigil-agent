import { useMemo } from "react";
import {
  useEveAgent,
  type EveAuthorizationPart,
  type EveDynamicToolPart,
  type EveMessage,
  type EveMessageData,
  type EveMessagePart,
  type UseEveAgentOptions,
} from "eve/react";

import type {
  AgentAuthorizationPart,
  AgentCustomPart,
  AgentMessage,
  AgentMessagePart,
  AgentRuntimeSession,
  AgentSessionStatus,
  AgentToolCallPart,
  AgentToolInputResponse,
} from "@sigil/agent";

export type UseEveRuntimeSessionOptions = Omit<
  UseEveAgentOptions<EveMessageData>,
  "reducer"
>;

export function useEveRuntimeSession(
  options: UseEveRuntimeSessionOptions = {},
): AgentRuntimeSession {
  const eve = useEveAgent(options);

  return useMemo(
    () => ({
      capabilities: {
        approvals: true,
        authorization: true,
        reset: true,
        streaming: true,
        toolInput: true,
      },
      data: { messages: eve.data.messages.map(mapEveMessage) },
      error: eve.error,
      reset: eve.reset,
      respondToToolInput: (responses: readonly AgentToolInputResponse[]) =>
        eve.send({ inputResponses: responses }),
      send: ({ clientContext, headers, message }) =>
        eve.send({
          clientContext:
            typeof clientContext === "string" || clientContext === undefined
              ? clientContext
              : JSON.stringify(clientContext),
          headers,
          message,
        }),
      status: mapEveStatus(eve.status),
    }),
    [eve],
  );
}

export function mapEveMessage(message: EveMessage): AgentMessage {
  return {
    id: message.id,
    role: message.role,
    parts: message.parts.map(mapEvePart).filter(isAgentMessagePart),
  };
}

export function mapEvePart(part: EveMessagePart): AgentMessagePart | undefined {
  switch (part.type) {
    case "text":
      return { type: "text", text: part.text };
    case "dynamic-tool":
      return mapToolCall(part);
    case "authorization":
      return mapAuthorization(part);
    case "reasoning":
      return customPart("reasoning", part);
    case "file":
      return customPart("file", part);
    case "step-start":
      return undefined;
  }
}

function mapToolCall(part: EveDynamicToolPart): AgentToolCallPart {
  const metadata = part.toolMetadata?.eve;
  return {
    type: "tool-call",
    id: part.toolCallId,
    name: metadata?.name ?? part.toolName,
    kind: metadata?.kind,
    state: part.state,
    input: part.input,
    ...(part.state === "output-available" ? { output: part.output } : {}),
    ...(part.state === "output-error" ? { errorText: part.errorText } : {}),
    ...(metadata?.inputRequest
      ? {
          inputRequest: {
            requestId: metadata.inputRequest.requestId,
            prompt: metadata.inputRequest.prompt,
            options: metadata.inputRequest.options?.map((option) => ({
              id: option.id,
              label: option.label,
              ...(option.style === "danger"
                ? { style: "danger" as const }
                : {}),
            })),
          },
        }
      : {}),
    ...(metadata?.inputResponse
      ? { inputResponse: metadata.inputResponse }
      : {}),
  };
}

function mapAuthorization(part: EveAuthorizationPart): AgentAuthorizationPart {
  return {
    type: "authorization",
    id: `${part.turnId}:${part.stepIndex}:${part.name}`,
    state: part.state,
    displayName: part.displayName,
    description: part.description,
    ...(part.state === "completed" ? { outcome: part.outcome } : {}),
    ...(part.authorization?.url
      ? { authorizationUrl: part.authorization.url }
      : {}),
  };
}

function customPart(name: string, value: unknown): AgentCustomPart {
  return { type: "custom", name, value };
}

function isAgentMessagePart(
  part: AgentMessagePart | undefined,
): part is AgentMessagePart {
  return part !== undefined;
}

function mapEveStatus(status: string): AgentSessionStatus {
  return status === "ready" ? "idle" : (status as AgentSessionStatus);
}
