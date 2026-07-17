import { useSyncExternalStore } from "react";
import type { StandardSchemaV1 } from "@standard-schema/spec";

import {
  serializeAttention,
  validateAttentionContext,
  type AttentionActivityEvent,
  type AttentionContext,
  type AttentionSelection,
} from "./attention.js";
import type { AttentionPrivacyLevel } from "./context-privacy.js";

const listeners = new Set<() => void>();
const drafts = new Map<string, ContextDraftState>();
let activeDraftScope = "default";

const MAX_ATTACHMENTS = 6;
const MAX_ATTACHMENT_TEXT_LENGTH = 192;
const MAX_CONTEXT_DRAFT_BYTES = 8 * 1024;

export type ContextRetention = "turn" | "session";
export type ContextAttachmentSource =
  | "application-selection"
  | "semantic-fork"
  | "agent-requested";
export type ContextAttachmentInclusion =
  | "user-added"
  | "automatic"
  | "agent-requested";

export interface TurnContextAttachment {
  readonly id: string;
  readonly source: ContextAttachmentSource;
  readonly inclusion: ContextAttachmentInclusion;
  readonly resource: {
    readonly kind: string;
    readonly id: string;
  };
  readonly label: string;
  readonly summary?: string;
  readonly retention: ContextRetention;
}

interface ContextDraftState {
  attachments: readonly TurnContextAttachment[];
  exclusions: readonly string[];
}

export interface AttentionContextPreview {
  readonly attachmentCount: number;
  readonly attachments: readonly TurnContextAttachment[];
  readonly byteLength: number;
  readonly estimatedTokens: number;
  readonly formatted: string;
  readonly history: readonly AttentionActivityEvent[];
  readonly selectionCount: number;
  readonly selections: readonly AttentionSelection[];
  readonly serialized: string;
  readonly summary: string;
  readonly truncatedAttachmentCount: number;
}

export interface ContextDraftPayload {
  readonly application?: string;
  readonly route?: string;
  readonly workspace?: AttentionContext["workspace"];
  readonly selection?: AttentionContext["selection"];
  readonly selections?: AttentionContext["selections"];
  readonly hover?: AttentionContext["hover"];
  readonly history?: AttentionContext["history"];
  readonly attachments?: readonly TurnContextAttachment[];
}

export const ContextAttachmentSchema = standardSchema<TurnContextAttachment>(
  (value) => {
    const issues = validateAttachment(value);
    return issues.length > 0 ? issues : (value as TurnContextAttachment);
  },
);

export const ContextDraftPayloadSchema = standardSchema<ContextDraftPayload>(
  (value) => {
    const issues = validateDraftPayload(value);
    return issues.length > 0 ? issues : (value as ContextDraftPayload);
  },
);

export function attentionSelectionKey(selection: AttentionSelection): string {
  return `selection:${selection.kind}:${selection.id}`;
}

export function attentionHistoryKey(event: AttentionActivityEvent): string {
  return `history:${event.timestamp}:${event.action}:${event.target.kind}:${event.target.id}`;
}

export function getContextDraftScope(): string {
  return activeDraftScope;
}

export function getAttentionExclusions(): readonly string[] {
  return getDraftState().exclusions;
}

export function getTurnContextAttachments(): readonly TurnContextAttachment[] {
  return getDraftState().attachments;
}

export function setContextDraftScope(scopeId: string): void {
  const normalized = scopeId.trim();
  if (!normalized) throw new Error("Context draft scope must be non-empty");
  if (activeDraftScope === normalized) return;
  activeDraftScope = normalized;
  getDraftState();
  emitChange();
}

export function addContextAttachment(attachment: TurnContextAttachment): void {
  const validated = validateAttachment(attachment);
  if (validated.length > 0)
    throw new Error(`Invalid context attachment: ${validated[0]?.message}`);
  const normalized = normalizeAttachment(attachment, "expanded");
  const state = getDraftState();
  state.attachments = [
    ...state.attachments.filter((item) => item.id !== normalized.id),
    normalized,
  ].slice(-MAX_ATTACHMENTS);
  emitChange();
}

export function addTurnContextAttachment(
  selection: AttentionSelection,
  retention: ContextRetention = "turn",
): void {
  addContextAttachment({
    id: attentionSelectionKey(selection),
    source: "application-selection",
    inclusion: "user-added",
    resource: { kind: selection.kind, id: selection.id },
    label: truncateAttachmentText(selection.label ?? selection.id),
    ...(selection.detail
      ? {
          summary: truncateAttachmentText(
            Object.entries(selection.detail)
              .sort(([left], [right]) => left.localeCompare(right))
              .map(([key, value]) => `${key}: ${value}`)
              .join(" · "),
          ),
        }
      : {}),
    retention,
  });
}

export function removeTurnContextAttachment(id: string): void {
  const state = getDraftState();
  const next = state.attachments.filter((item) => item.id !== id);
  if (next.length === state.attachments.length) return;
  state.attachments = next;
  emitChange();
}

export function moveTurnContextAttachment(id: string, direction: -1 | 1): void {
  const state = getDraftState();
  const index = state.attachments.findIndex((item) => item.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= state.attachments.length) return;
  const next = [...state.attachments];
  [next[index], next[target]] = [next[target]!, next[index]!];
  state.attachments = next;
  emitChange();
}

export function setTurnContextAttachmentRetention(
  id: string,
  retention: ContextRetention,
): void {
  let changed = false;
  const state = getDraftState();
  state.attachments = state.attachments.map((item) => {
    if (item.id !== id || item.retention === retention) return item;
    changed = true;
    return { ...item, retention };
  });
  if (changed) emitChange();
}

export function clearTurnContextAttachments(): void {
  const state = getDraftState();
  const next = state.attachments.filter((item) => item.retention === "session");
  if (next.length === state.attachments.length) return;
  state.attachments = next;
  emitChange();
}

export function clearContextDraft(): void {
  const state = getDraftState();
  if (state.exclusions.length === 0 && state.attachments.length === 0) return;
  state.exclusions = [];
  state.attachments = [];
  emitChange();
}

export function resetContextDraftForTests(): void {
  drafts.clear();
  activeDraftScope = "default";
  emitChange();
}

export function setAttentionItemExcluded(key: string, excluded: boolean): void {
  const state = getDraftState();
  const next = new Set(state.exclusions);
  if (excluded) next.add(key);
  else next.delete(key);
  state.exclusions = [...next].sort();
  emitChange();
}

export function clearAttentionExclusions(): void {
  const state = getDraftState();
  if (state.exclusions.length === 0) return;
  state.exclusions = [];
  emitChange();
}

export function useAttentionExclusions(): readonly string[] {
  return useSyncExternalStore(
    subscribeContextDraft,
    getAttentionExclusions,
    getAttentionExclusions,
  );
}

export function useTurnContextAttachments(): readonly TurnContextAttachment[] {
  return useSyncExternalStore(
    subscribeContextDraft,
    getTurnContextAttachments,
    getTurnContextAttachments,
  );
}

export function serializeAttentionDraft(
  context: AttentionContext | null,
  privacy: AttentionPrivacyLevel,
  excludedKeys: readonly string[] = getAttentionExclusions(),
  contextAttachments: readonly TurnContextAttachment[] = getTurnContextAttachments(),
): string {
  const attention = context
    ? (JSON.parse(
        serializeAttention(
          applyAttentionExclusions(context, excludedKeys),
          privacy,
        ),
      ) as Record<string, unknown>)
    : {};
  const normalizedAttachments = contextAttachments
    .slice(0, MAX_ATTACHMENTS)
    .map((attachment) => normalizeAttachment(attachment, privacy));
  const serialized = fitContextPayload(attention, normalizedAttachments);
  const parsed: unknown = JSON.parse(serialized);
  const issues = validateDraftPayload(parsed);
  if (issues.length > 0)
    throw new Error(
      `Invalid context draft serialization: ${issues[0]?.message}`,
    );
  return serialized;
}

export function createAttentionContextPreview(
  context: AttentionContext | null,
  privacy: AttentionPrivacyLevel,
  excludedKeys: readonly string[] = getAttentionExclusions(),
  contextAttachments: readonly TurnContextAttachment[] = getTurnContextAttachments(),
): AttentionContextPreview {
  const serialized = serializeAttentionDraft(
    context,
    privacy,
    excludedKeys,
    contextAttachments,
  );
  const normalized = JSON.parse(serialized) as Partial<AttentionContext> & {
    attachments?: TurnContextAttachment[];
  };
  const selections = normalized.selections?.length
    ? normalized.selections
    : normalized.selection
      ? [normalized.selection]
      : [];
  const history = normalized.history ?? [];
  const normalizedAttachments = normalized.attachments ?? [];
  const truncatedAttachmentCount = Math.max(
    0,
    contextAttachments.length - normalizedAttachments.length,
  );
  const byteLength = new TextEncoder().encode(serialized).byteLength;
  const parts = [
    `${selections.length} selection${selections.length === 1 ? "" : "s"}`,
    `${normalizedAttachments.length} attachment${normalizedAttachments.length === 1 ? "" : "s"}`,
    `${history.length} recent action${history.length === 1 ? "" : "s"}`,
  ];
  return {
    attachmentCount: normalizedAttachments.length,
    attachments: normalizedAttachments,
    byteLength,
    estimatedTokens: Math.ceil(byteLength / 4),
    formatted: JSON.stringify(normalized, null, 2),
    history,
    selectionCount: selections.length,
    selections,
    serialized,
    summary: parts.join(" · "),
    truncatedAttachmentCount,
  };
}

export function applyAttentionExclusions(
  context: AttentionContext,
  excludedKeys: readonly string[],
): AttentionContext {
  if (excludedKeys.length === 0) return context;
  const excluded = new Set(excludedKeys);
  const selectionCandidates = deduplicateSelections([
    ...(context.selection ? [context.selection] : []),
    ...(context.selections ?? []),
  ]);
  const selections = selectionCandidates.filter(
    (selection) => !excluded.has(attentionSelectionKey(selection)),
  );
  const excludedTargets = new Set(
    selectionCandidates
      .filter((selection) => excluded.has(attentionSelectionKey(selection)))
      .map((selection) => `${selection.kind}\u0000${selection.id}`),
  );
  const history = (context.history ?? []).filter(
    (event) =>
      !excluded.has(attentionHistoryKey(event)) &&
      !excludedTargets.has(`${event.target.kind}\u0000${event.target.id}`),
  );
  const hover =
    context.hover &&
    !excluded.has(attentionSelectionKey(context.hover)) &&
    !excludedTargets.has(`${context.hover.kind}\u0000${context.hover.id}`)
      ? context.hover
      : undefined;
  return {
    ...context,
    selection: selections[0],
    selections: selections.length > 0 ? selections : undefined,
    history: history.length > 0 ? history : undefined,
    hover,
  };
}

function deduplicateSelections(
  selections: readonly AttentionSelection[],
): AttentionSelection[] {
  const seen = new Set<string>();
  return selections.filter((selection) => {
    const key = `${selection.kind}\u0000${selection.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function subscribeContextDraft(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emitChange(): void {
  listeners.forEach((listener) => listener());
}

function getDraftState(): ContextDraftState {
  let state = drafts.get(activeDraftScope);
  if (!state) {
    state = { attachments: [], exclusions: [] };
    drafts.set(activeDraftScope, state);
  }
  return state;
}

function normalizeAttachment(
  attachment: TurnContextAttachment,
  privacy: AttentionPrivacyLevel,
): TurnContextAttachment {
  return {
    id: truncateAttachmentText(attachment.id),
    source: attachment.source,
    inclusion: attachment.inclusion,
    resource: {
      kind: truncateAttachmentText(attachment.resource.kind),
      id: truncateAttachmentText(attachment.resource.id),
    },
    label:
      privacy === "minimal"
        ? truncateAttachmentText(attachment.resource.id)
        : truncateAttachmentText(attachment.label),
    ...(privacy === "minimal" || attachment.summary === undefined
      ? {}
      : { summary: truncateAttachmentText(attachment.summary) }),
    retention: attachment.retention,
  };
}

function fitContextPayload(
  attention: Record<string, unknown>,
  contextAttachments: TurnContextAttachment[],
): string {
  const included = contextAttachments.map((attachment) => ({ ...attachment }));
  let serialized = serializeContextPayload(attention, included);
  if (byteLength(serialized) <= MAX_CONTEXT_DRAFT_BYTES) return serialized;

  for (let index = included.length - 1; index >= 0; index -= 1) {
    if (included[index]?.summary === undefined) continue;
    delete included[index].summary;
    serialized = serializeContextPayload(attention, included);
    if (byteLength(serialized) <= MAX_CONTEXT_DRAFT_BYTES) return serialized;
  }
  while (included.length > 0) {
    included.pop();
    serialized = serializeContextPayload(attention, included);
    if (byteLength(serialized) <= MAX_CONTEXT_DRAFT_BYTES) return serialized;
  }
  return serialized;
}

function serializeContextPayload(
  attention: Record<string, unknown>,
  included: readonly TurnContextAttachment[],
): string {
  return JSON.stringify({
    ...attention,
    ...(included.length > 0 ? { attachments: included } : {}),
  });
}

function validateDraftPayload(value: unknown): StandardSchemaV1.Issue[] {
  if (!isRecord(value)) return [issue("Expected a context draft payload")];
  const { attachments, ...attention } = value;
  const issues: StandardSchemaV1.Issue[] = [];
  if (Object.keys(attention).length > 0)
    issues.push(...validateAttentionContext(attention));
  if (attachments !== undefined) {
    if (!Array.isArray(attachments))
      issues.push(issue("Expected attachments", "attachments"));
    else
      attachments.forEach((attachment, index) =>
        issues.push(...validateAttachment(attachment, ["attachments", index])),
      );
  }
  return issues;
}

function validateAttachment(
  value: unknown,
  path: readonly PropertyKey[] = [],
): StandardSchemaV1.Issue[] {
  if (!isRecord(value)) return [issue("Expected an attachment", ...path)];
  const issues: StandardSchemaV1.Issue[] = [];
  if (
    !hasOnlyKeys(value, [
      "id",
      "source",
      "inclusion",
      "resource",
      "label",
      "summary",
      "retention",
    ])
  )
    issues.push(issue("Unexpected attachment field", ...path));
  for (const key of ["id", "label"] as const)
    if (typeof value[key] !== "string")
      issues.push(issue("Expected a string", ...path, key));
  if (value.summary !== undefined && typeof value.summary !== "string")
    issues.push(issue("Expected a string", ...path, "summary"));
  if (
    value.source !== "application-selection" &&
    value.source !== "semantic-fork" &&
    value.source !== "agent-requested"
  )
    issues.push(issue("Expected a supported source", ...path, "source"));
  if (
    value.inclusion !== "user-added" &&
    value.inclusion !== "automatic" &&
    value.inclusion !== "agent-requested"
  )
    issues.push(issue("Expected a supported inclusion", ...path, "inclusion"));
  if (value.retention !== "turn" && value.retention !== "session")
    issues.push(
      issue("Expected turn or session retention", ...path, "retention"),
    );
  if (!isRecord(value.resource))
    issues.push(issue("Expected a resource", ...path, "resource"));
  else {
    if (!hasOnlyKeys(value.resource, ["kind", "id"]))
      issues.push(issue("Unexpected resource field", ...path, "resource"));
    for (const key of ["kind", "id"] as const)
      if (typeof value.resource[key] !== "string")
        issues.push(issue("Expected a string", ...path, "resource", key));
  }
  return issues;
}

function standardSchema<T>(
  validate: (value: unknown) => T | readonly StandardSchemaV1.Issue[],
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

function issue(
  message: string,
  ...path: PropertyKey[]
): StandardSchemaV1.Issue {
  return { message, path };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
): boolean {
  const keys = new Set(allowed);
  return Object.keys(value).every((key) => keys.has(key));
}

function truncateAttachmentText(value: string): string {
  return value.length <= MAX_ATTACHMENT_TEXT_LENGTH
    ? value
    : `${value.slice(0, MAX_ATTACHMENT_TEXT_LENGTH - 1)}…`;
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}
