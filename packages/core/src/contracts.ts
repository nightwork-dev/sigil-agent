import type { ReactNode } from "react";
import type { StandardSchemaV1 } from "@standard-schema/spec";

export type AgentSessionStatus = "idle" | "submitted" | "streaming" | "error";

export interface AgentTextPart {
  readonly type: "text";
  readonly text: string;
}

export interface AgentReasoningPart {
  readonly type: "reasoning";
  readonly text: string;
  readonly state?: "streaming" | "done";
}

export interface AgentFilePart {
  readonly type: "file";
  readonly mediaType: string;
  readonly filename?: string;
  readonly size?: number;
  readonly url?: string;
}

export interface AgentToolInputOption {
  readonly id: string;
  readonly label: string;
  readonly style?: "default" | "primary" | "danger";
}

export interface AgentToolInputRequest {
  readonly requestId: string;
  readonly prompt: string;
  readonly options?: readonly AgentToolInputOption[];
}

export interface AgentToolInputResponse {
  readonly optionId?: string;
  readonly requestId: string;
  readonly text?: string;
}

export type AgentToolCallState =
  | "input-streaming"
  | "input-available"
  | "approval-requested"
  | "approval-responded"
  | "output-available"
  | "output-denied"
  | "output-error";

export interface AgentToolCallPart {
  readonly type: "tool-call";
  readonly id: string;
  readonly name: string;
  readonly kind?: "tool-call" | "skill-call" | "subagent-call";
  readonly state: AgentToolCallState;
  readonly input?: unknown;
  readonly output?: unknown;
  readonly errorText?: string;
  readonly inputRequest?: AgentToolInputRequest;
  readonly inputResponse?: AgentToolInputResponse;
}

export type AgentAuthorizationState = "required" | "completed";
export type AgentAuthorizationOutcome =
  | "authorized"
  | "declined"
  | "failed"
  | "timed-out";

export interface AgentAuthorizationPart {
  readonly type: "authorization";
  readonly id: string;
  readonly state: AgentAuthorizationState;
  readonly displayName: string;
  readonly description: string;
  readonly outcome?: AgentAuthorizationOutcome;
  readonly authorizationUrl?: string;
}

export type AgentMessagePart =
  | AgentTextPart
  | AgentReasoningPart
  | AgentFilePart
  | AgentToolCallPart
  | AgentAuthorizationPart;

export interface AgentMessage {
  readonly id: string;
  readonly role: "user" | "assistant" | "system";
  readonly parts: readonly AgentMessagePart[];
}

export interface AgentSessionData {
  readonly messages: readonly AgentMessage[];
}

export interface AgentSendInput {
  readonly message: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly clientContext?: string;
}

export interface AgentRuntimeError {
  readonly message: string;
  readonly code?: string;
}

export type AgentTurnResult =
  | { readonly status: "succeeded" }
  | { readonly status: "failed"; readonly error: AgentRuntimeError }
  | { readonly status: "cancelled" };

export interface AgentRuntimeCapabilities {
  readonly approvals?: boolean;
  readonly authorization?: boolean;
  readonly reset?: boolean;
  readonly stop?: boolean;
  readonly streaming?: boolean;
  readonly toolInput?: boolean;
}

export interface AgentRuntimeSession {
  readonly capabilities: AgentRuntimeCapabilities;
  readonly data: AgentSessionData;
  readonly error?: Error;
  readonly status: AgentSessionStatus;
  send(input: AgentSendInput): Promise<AgentTurnResult>;
  reset?(): void;
  stop?(): void;
  respondToToolInput?(
    responses: readonly AgentToolInputResponse[],
  ): Promise<AgentTurnResult>;
}

export interface AgentApprovalPresentation {
  readonly part: AgentToolCallPart;
  readonly allowOnce: () => void | Promise<void>;
  readonly deny: () => void | Promise<void>;
  readonly alwaysAllow?: () => void | Promise<void>;
}

export interface AgentThreadSummary {
  readonly id: string;
  readonly title: string;
  readonly updatedAt: string;
  readonly forkedFromThreadId?: string;
}

export interface AgentForkIntent {
  readonly sourceThreadId: string;
  readonly sourceRevision?: number;
}

export interface AgentThreadControls {
  readonly activeThreadId: string;
  readonly threads: readonly AgentThreadSummary[];
  createThread(): void | Promise<void>;
  forkActiveThread(intent?: AgentForkIntent): void | Promise<void>;
  selectThread(threadId: string): void | Promise<void>;
}

export interface AgentNavigationAction {
  readonly label: string;
  readonly render?: ReactNode;
  readonly run?: () => void;
}

export function hasPendingApproval(session: AgentRuntimeSession): boolean {
  return session.data.messages.some((message) =>
    message.parts.some(
      (part) =>
        part.type === "tool-call" && part.state === "approval-requested",
    ),
  );
}

export function isAgentSessionBusy(session: AgentRuntimeSession): boolean {
  return session.status === "submitted" || session.status === "streaming";
}

type SchemaIssue = StandardSchemaV1.Issue;

function schema<T>(
  validate: (value: unknown) => T | readonly SchemaIssue[],
): StandardSchemaV1<unknown, T> {
  return {
    "~standard": {
      version: 1,
      vendor: "sigil-agent",
      validate(value) {
        const result = validate(value);
        return Array.isArray(result)
          ? { issues: result }
          : { value: result as T };
      },
    },
  };
}

function issue(message: string, ...path: PropertyKey[]): SchemaIssue {
  return { message, path };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const messageRoles = new Set(["user", "assistant", "system"]);
const sessionStatuses = new Set(["idle", "submitted", "streaming", "error"]);
const toolCallStates = new Set([
  "input-streaming",
  "input-available",
  "approval-requested",
  "approval-responded",
  "output-available",
  "output-denied",
  "output-error",
]);
const toolCallKinds = new Set(["tool-call", "skill-call", "subagent-call"]);
const authorizationOutcomes = new Set([
  "authorized",
  "declined",
  "failed",
  "timed-out",
]);
const capabilityKeys = new Set([
  "approvals",
  "authorization",
  "reset",
  "stop",
  "streaming",
  "toolInput",
]);

function validateToolInputResponse(
  value: unknown,
  path: readonly PropertyKey[] = [],
): SchemaIssue[] {
  if (!isRecord(value))
    return [issue("Expected a tool input response", ...path)];
  const issues: SchemaIssue[] = [];
  if (typeof value.requestId !== "string")
    issues.push(issue("Expected a string", ...path, "requestId"));
  if (value.optionId !== undefined && typeof value.optionId !== "string")
    issues.push(issue("Expected a string", ...path, "optionId"));
  if (value.text !== undefined && typeof value.text !== "string")
    issues.push(issue("Expected a string", ...path, "text"));
  if (!hasOnlyKeys(value, ["requestId", "optionId", "text"]))
    issues.push(issue("Unexpected tool input response field", ...path));
  return issues;
}

function validateToolCallPart(
  value: unknown,
  path: readonly PropertyKey[] = [],
): SchemaIssue[] {
  if (!isRecord(value)) return [issue("Expected a tool call part", ...path)];
  const issues: SchemaIssue[] = [];
  if (value.type !== "tool-call")
    issues.push(issue("Expected tool-call", ...path, "type"));
  if (typeof value.id !== "string")
    issues.push(issue("Expected a string", ...path, "id"));
  if (typeof value.name !== "string")
    issues.push(issue("Expected a string", ...path, "name"));
  if (typeof value.state !== "string" || !toolCallStates.has(value.state))
    issues.push(
      issue("Expected a supported tool-call state", ...path, "state"),
    );
  if (
    value.kind !== undefined &&
    (typeof value.kind !== "string" || !toolCallKinds.has(value.kind))
  ) {
    issues.push(issue("Expected a supported tool-call kind", ...path, "kind"));
  }
  if (value.errorText !== undefined && typeof value.errorText !== "string")
    issues.push(issue("Expected a string", ...path, "errorText"));
  if (
    !hasOnlyKeys(value, [
      "type",
      "id",
      "name",
      "kind",
      "state",
      "input",
      "output",
      "errorText",
      "inputRequest",
      "inputResponse",
    ])
  )
    issues.push(issue("Unexpected tool-call field", ...path));
  if (value.inputResponse !== undefined)
    issues.push(
      ...validateToolInputResponse(value.inputResponse, [
        ...path,
        "inputResponse",
      ]),
    );
  if (value.inputRequest !== undefined) {
    if (!isRecord(value.inputRequest)) {
      issues.push(
        issue("Expected a tool input request", ...path, "inputRequest"),
      );
    } else {
      if (!hasOnlyKeys(value.inputRequest, ["requestId", "prompt", "options"]))
        issues.push(
          issue("Unexpected tool input request field", ...path, "inputRequest"),
        );
      if (typeof value.inputRequest.requestId !== "string")
        issues.push(
          issue("Expected a string", ...path, "inputRequest", "requestId"),
        );
      if (typeof value.inputRequest.prompt !== "string")
        issues.push(
          issue("Expected a string", ...path, "inputRequest", "prompt"),
        );
      if (
        value.inputRequest.options !== undefined &&
        (!Array.isArray(value.inputRequest.options) ||
          !value.inputRequest.options.every(
            (option) =>
              isRecord(option) &&
              hasOnlyKeys(option, ["id", "label", "style"]) &&
              typeof option.id === "string" &&
              typeof option.label === "string" &&
              (option.style === undefined ||
                option.style === "default" ||
                option.style === "primary" ||
                option.style === "danger"),
          ))
      ) {
        issues.push(
          issue(
            "Expected supported tool input options",
            ...path,
            "inputRequest",
            "options",
          ),
        );
      }
    }
  }
  return issues;
}

function validateAuthorizationPart(
  value: unknown,
  path: readonly PropertyKey[] = [],
): SchemaIssue[] {
  if (!isRecord(value))
    return [issue("Expected an authorization part", ...path)];
  const issues: SchemaIssue[] = [];
  if (value.type !== "authorization")
    issues.push(issue("Expected authorization", ...path, "type"));
  for (const field of ["id", "displayName", "description"] as const) {
    if (typeof value[field] !== "string")
      issues.push(issue("Expected a string", ...path, field));
  }
  if (value.state !== "required" && value.state !== "completed")
    issues.push(
      issue("Expected a supported authorization state", ...path, "state"),
    );
  if (
    value.outcome !== undefined &&
    (typeof value.outcome !== "string" ||
      !authorizationOutcomes.has(value.outcome))
  ) {
    issues.push(
      issue("Expected a supported authorization outcome", ...path, "outcome"),
    );
  }
  if (
    value.authorizationUrl !== undefined &&
    typeof value.authorizationUrl !== "string"
  ) {
    issues.push(issue("Expected a string", ...path, "authorizationUrl"));
  }
  if (
    !hasOnlyKeys(value, [
      "type",
      "id",
      "state",
      "displayName",
      "description",
      "outcome",
      "authorizationUrl",
    ])
  )
    issues.push(issue("Unexpected authorization field", ...path));
  return issues;
}

function validateMessagePart(
  value: unknown,
  path: readonly PropertyKey[] = [],
): SchemaIssue[] {
  if (!isRecord(value) || typeof value.type !== "string")
    return [issue("Expected a supported message part", ...path)];
  switch (value.type) {
    case "text": {
      const issues =
        typeof value.text === "string"
          ? []
          : [issue("Expected text content", ...path, "text")];
      if (!hasOnlyKeys(value, ["type", "text"]))
        issues.push(issue("Unexpected text field", ...path));
      return issues;
    }
    case "reasoning": {
      const issues =
        typeof value.text === "string"
          ? []
          : [issue("Expected reasoning content", ...path, "text")];
      if (
        value.state !== undefined &&
        value.state !== "streaming" &&
        value.state !== "done"
      ) {
        issues.push(
          issue("Expected a supported reasoning state", ...path, "state"),
        );
      }
      if (!hasOnlyKeys(value, ["type", "text", "state"]))
        issues.push(issue("Unexpected reasoning field", ...path));
      return issues;
    }
    case "file": {
      const issues: SchemaIssue[] = [];
      if (typeof value.mediaType !== "string")
        issues.push(issue("Expected a media type", ...path, "mediaType"));
      if (value.filename !== undefined && typeof value.filename !== "string")
        issues.push(issue("Expected a string", ...path, "filename"));
      if (
        value.size !== undefined &&
        (typeof value.size !== "number" ||
          !Number.isFinite(value.size) ||
          value.size < 0)
      ) {
        issues.push(issue("Expected a non-negative size", ...path, "size"));
      }
      if (value.url !== undefined && typeof value.url !== "string")
        issues.push(issue("Expected a string", ...path, "url"));
      if (!hasOnlyKeys(value, ["type", "mediaType", "filename", "size", "url"]))
        issues.push(issue("Unexpected file field", ...path));
      return issues;
    }
    case "tool-call":
      return validateToolCallPart(value, path);
    case "authorization":
      return validateAuthorizationPart(value, path);
    default:
      return [issue("Expected a supported message part", ...path, "type")];
  }
}

export const AgentMessageSchema = schema<AgentMessage>((value) => {
  if (!isRecord(value)) return [issue("Expected an agent message object")];
  const issues: SchemaIssue[] = [];
  if (typeof value.id !== "string")
    issues.push(issue("Expected a string", "id"));
  if (typeof value.role !== "string" || !messageRoles.has(value.role)) {
    issues.push(issue("Expected a supported message role", "role"));
  }
  if (!Array.isArray(value.parts)) {
    issues.push(issue("Expected message parts", "parts"));
  } else {
    value.parts.forEach((part, index) => {
      issues.push(...validateMessagePart(part, ["parts", index]));
    });
  }
  if (!hasOnlyKeys(value, ["id", "role", "parts"]))
    issues.push(issue("Unexpected message field"));
  return issues.length > 0 ? issues : (value as unknown as AgentMessage);
});

export const AgentMessagePartSchema = schema<AgentMessagePart>((value) => {
  const issues = validateMessagePart(value);
  return issues.length > 0 ? issues : (value as AgentMessagePart);
});

export const AgentToolCallPartSchema = schema<AgentToolCallPart>((value) => {
  const issues = validateToolCallPart(value);
  return issues.length > 0 ? issues : (value as AgentToolCallPart);
});

export const AgentAuthorizationPartSchema = schema<AgentAuthorizationPart>(
  (value) => {
    const issues = validateAuthorizationPart(value);
    return issues.length > 0 ? issues : (value as AgentAuthorizationPart);
  },
);

export const AgentToolInputResponseSchema = schema<AgentToolInputResponse>(
  (value) => {
    const issues = validateToolInputResponse(value);
    return issues.length > 0 ? issues : (value as AgentToolInputResponse);
  },
);

export const AgentRuntimeCapabilitiesSchema = schema<AgentRuntimeCapabilities>(
  (value) => {
    if (!isRecord(value)) return [issue("Expected runtime capabilities")];
    const issues: SchemaIssue[] = [];
    for (const [key, capability] of Object.entries(value)) {
      if (!capabilityKeys.has(key))
        issues.push(issue("Unexpected runtime capability", key));
      else if (typeof capability !== "boolean")
        issues.push(issue("Expected a boolean", key));
    }
    return issues.length > 0 ? issues : (value as AgentRuntimeCapabilities);
  },
);

export const AgentSendInputSchema = schema<AgentSendInput>((value) => {
  if (!isRecord(value)) return [issue("Expected an agent send input")];
  const issues: SchemaIssue[] = [];
  if (typeof value.message !== "string")
    issues.push(issue("Expected a string", "message"));
  if (
    value.headers !== undefined &&
    (!isRecord(value.headers) ||
      !Object.values(value.headers).every(
        (header) => typeof header === "string",
      ))
  ) {
    issues.push(issue("Expected string headers", "headers"));
  }
  if (
    value.clientContext !== undefined &&
    typeof value.clientContext !== "string"
  ) {
    issues.push(issue("Expected serialized client context", "clientContext"));
  }
  if (!hasOnlyKeys(value, ["message", "headers", "clientContext"]))
    issues.push(issue("Unexpected send input field"));
  return issues.length > 0 ? issues : (value as unknown as AgentSendInput);
});

export const AgentRuntimeSessionSchema = schema<AgentRuntimeSession>(
  (value) => {
    if (!isRecord(value)) return [issue("Expected an agent runtime session")];
    const issues: SchemaIssue[] = [];
    if (
      !hasOnlyKeys(value, [
        "capabilities",
        "data",
        "error",
        "status",
        "send",
        "reset",
        "stop",
        "respondToToolInput",
      ])
    )
      issues.push(issue("Unexpected runtime session field"));
    if (typeof value.status !== "string" || !sessionStatuses.has(value.status))
      issues.push(issue("Expected a supported session status", "status"));
    if (typeof value.send !== "function")
      issues.push(issue("Expected a send function", "send"));
    for (const method of ["reset", "stop", "respondToToolInput"] as const) {
      if (value[method] !== undefined && typeof value[method] !== "function")
        issues.push(issue("Expected a function", method));
    }
    if (value.error !== undefined && !(value.error instanceof Error))
      issues.push(issue("Expected an Error", "error"));
    const capabilityResult = validateCapabilities(value.capabilities);
    issues.push(
      ...capabilityResult.map((entry) => prefixIssue(entry, "capabilities")),
    );
    if (
      !isRecord(value.data) ||
      !hasOnlyKeys(value.data, ["messages"]) ||
      !Array.isArray(value.data.messages)
    ) {
      issues.push(issue("Expected session messages", "data", "messages"));
    } else {
      value.data.messages.forEach((message, index) => {
        const result = validateMessage(message);
        issues.push(
          ...result.map((entry) =>
            prefixIssue(entry, "data", "messages", index),
          ),
        );
      });
    }
    return issues.length > 0
      ? issues
      : (value as unknown as AgentRuntimeSession);
  },
);

export const AgentTurnResultSchema = schema<AgentTurnResult>((value) => {
  if (!isRecord(value)) return [issue("Expected a turn result object")];
  if (
    (value.status === "succeeded" || value.status === "cancelled") &&
    hasOnlyKeys(value, ["status"])
  ) {
    return value as unknown as AgentTurnResult;
  }
  if (
    value.status === "failed" &&
    isRecord(value.error) &&
    typeof value.error.message === "string" &&
    (value.error.code === undefined || typeof value.error.code === "string") &&
    hasOnlyKeys(value, ["status", "error"]) &&
    hasOnlyKeys(value.error, ["message", "code"])
  ) {
    return value as unknown as AgentTurnResult;
  }
  return [
    issue("Expected succeeded, failed, or cancelled turn result", "status"),
  ];
});

function validateCapabilities(value: unknown): SchemaIssue[] {
  if (!isRecord(value)) return [issue("Expected runtime capabilities")];
  const issues: SchemaIssue[] = [];
  for (const [key, capability] of Object.entries(value)) {
    if (!capabilityKeys.has(key))
      issues.push(issue("Unexpected runtime capability", key));
    else if (typeof capability !== "boolean")
      issues.push(issue("Expected a boolean", key));
  }
  return issues;
}

function validateMessage(value: unknown): SchemaIssue[] {
  if (!isRecord(value)) return [issue("Expected an agent message object")];
  const issues: SchemaIssue[] = [];
  if (typeof value.id !== "string")
    issues.push(issue("Expected a string", "id"));
  if (typeof value.role !== "string" || !messageRoles.has(value.role))
    issues.push(issue("Expected a supported message role", "role"));
  if (!Array.isArray(value.parts))
    issues.push(issue("Expected message parts", "parts"));
  else
    value.parts.forEach((part, index) =>
      issues.push(...validateMessagePart(part, ["parts", index])),
    );
  if (!hasOnlyKeys(value, ["id", "role", "parts"]))
    issues.push(issue("Unexpected message field"));
  return issues;
}

function hasOnlyKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
): boolean {
  const allowedKeys = new Set(allowed);
  return Object.keys(value).every((key) => allowedKeys.has(key));
}

function prefixIssue(
  value: SchemaIssue,
  ...prefix: PropertyKey[]
): SchemaIssue {
  return { ...value, path: [...prefix, ...(value.path ?? [])] };
}
