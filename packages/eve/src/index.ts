import { useCallback, useMemo, useRef } from "react";
import {
  useEveAgent,
  type EveAuthorizationPart,
  type EveDynamicToolPart,
  type EveMessage,
  type EveMessageData,
  type EveMessagePart,
  type UseEveAgentSnapshot,
  type UseEveAgentStatus,
  type UseEveAgentHelpers,
  type UseEveAgentOptions,
} from "eve/react";

import type {
  AgentAuthorizationPart,
  AgentFilePart,
  AgentMessage,
  AgentMessagePart,
  AgentReasoningPart,
  AgentRuntimeError,
  AgentRuntimeSession,
  AgentSessionStatus,
  AgentTurnResult,
  AgentToolCallPart,
  AgentToolInputResponse,
} from "@niwork/agent";

export type UseEveRuntimeSessionOptions = Omit<
  UseEveAgentOptions<EveMessageData>,
  "reducer"
>;

type EveRuntimeSendInput = Parameters<
  UseEveAgentHelpers<EveMessageData>["send"]
>[0];

type EveFinishedTurn = Pick<
  UseEveAgentSnapshot<EveMessageData>,
  "error" | "status"
> | null;

export interface EveRuntimeSessionSource {
  readonly data: EveMessageData;
  readonly error: Error | null | undefined;
  readonly status: UseEveAgentStatus;
  execute(input: EveRuntimeSendInput): Promise<{
    readonly finished: EveFinishedTurn;
    readonly cancelled: boolean;
  }>;
  reset(): void;
  stop(): void;
}

export function useEveRuntimeSession(
  options: UseEveRuntimeSessionOptions = {},
): AgentRuntimeSession {
  const lastFinishedRef = useRef<UseEveAgentSnapshot<EveMessageData> | null>(
    null,
  );
  const cancelledRef = useRef(false);
  const onFinishRef = useRef(options.onFinish);
  onFinishRef.current = options.onFinish;
  const eve = useEveAgent({
    ...options,
    onFinish: (snapshot) => {
      lastFinishedRef.current = snapshot;
      onFinishRef.current?.(snapshot);
    },
  });

  const execute = useCallback(
    async (input: Parameters<typeof eve.send>[0]) => {
      lastFinishedRef.current = null;
      cancelledRef.current = false;
      await eve.send(input);
      const finished =
        lastFinishedRef.current as UseEveAgentSnapshot<EveMessageData> | null;
      return { finished, cancelled: cancelledRef.current };
    },
    [eve],
  );

  const stop = useCallback(() => {
    cancelledRef.current = true;
    eve.stop();
  }, [eve]);

  return useMemo(
    () =>
      createEveRuntimeSession({
        data: eve.data,
        error: eve.error,
        status: eve.status,
        execute,
        reset: eve.reset,
        stop,
      }),
    [eve.data, eve.error, eve.reset, eve.status, execute, stop],
  );
}

export function createEveRuntimeSession(
  source: EveRuntimeSessionSource,
): AgentRuntimeSession {
  const runTurn = async (
    input: EveRuntimeSendInput,
  ): Promise<AgentTurnResult> => {
    try {
      const result = await source.execute(input);
      return resolveEveTurnResult(result.finished, result.cancelled);
    } catch (error) {
      return { status: "failed", error: runtimeError(error) };
    }
  };

  return {
    capabilities: {
      approvals: true,
      authorization: true,
      reset: true,
      stop: true,
      streaming: true,
      toolInput: true,
    },
    data: { messages: source.data.messages.map(mapEveMessage) },
    ...(source.error ? { error: source.error } : {}),
    reset: source.reset,
    respondToToolInput: (responses: readonly AgentToolInputResponse[]) =>
      runTurn({ inputResponses: responses }),
    send: ({ clientContext, headers, message }) =>
      runTurn({
        clientContext,
        headers,
        message,
      }),
    stop: source.stop,
    status: mapEveStatus(source.status),
  };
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
      return mapReasoning(part);
    case "file":
      return mapFile(part);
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
    kind: mapToolKind(metadata?.kind),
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
              ...(option.style ? { style: option.style } : {}),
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

function mapReasoning(
  part: Extract<EveMessagePart, { type: "reasoning" }>,
): AgentReasoningPart {
  return {
    type: "reasoning",
    text: part.text,
    ...(part.state ? { state: part.state } : {}),
  };
}

function mapFile(
  part: Extract<EveMessagePart, { type: "file" }>,
): AgentFilePart {
  return {
    type: "file",
    mediaType: part.mediaType,
    ...(part.filename ? { filename: part.filename } : {}),
    ...(part.size === undefined ? {} : { size: part.size }),
    ...(part.url ? { url: part.url } : {}),
  };
}

function isAgentMessagePart(
  part: AgentMessagePart | undefined,
): part is AgentMessagePart {
  return part !== undefined;
}

function mapToolKind(kind: string | undefined): AgentToolCallPart["kind"] {
  switch (kind) {
    case "tool-call":
    case "subagent-call":
      return kind;
    case "load-skill":
    case "skill-call":
      return "skill-call";
    default:
      return undefined;
  }
}

function mapEveStatus(status: UseEveAgentStatus): AgentSessionStatus {
  switch (status) {
    case "ready":
      return "idle";
    case "submitted":
    case "streaming":
    case "error":
      return status;
  }
}

function runtimeError(error: unknown): AgentRuntimeError {
  return {
    message: error instanceof Error ? error.message : "The agent turn failed.",
  };
}

export function resolveEveTurnResult(
  finished: EveFinishedTurn,
  cancelled: boolean,
): AgentTurnResult {
  if (cancelled) return { status: "cancelled" };
  if (finished?.status === "error") {
    return {
      status: "failed",
      error: runtimeError(
        finished.error ?? new Error("The agent turn failed."),
      ),
    };
  }
  return { status: "succeeded" };
}
