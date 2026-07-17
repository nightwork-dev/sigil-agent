import {
  createContext,
  createElement,
  useContext,
  type ReactNode,
} from "react";
import type { StandardSchemaV1 } from "@standard-schema/spec";

import type { AttentionPrivacyLevel } from "./context-privacy.js";

const MAX_SERIALIZED_BYTES = 4 * 1024;
const MAX_REQUIRED_FIELD_LENGTH = 128;
const MAX_SELECTIONS = 12;
const MAX_HISTORY = 40;
const MAX_FOCUSED_HISTORY = 8;
const MAX_HOVER_HISTORY = 2;

export interface AttentionSelection {
  readonly kind: string;
  readonly id: string;
  readonly label?: string;
  readonly detail?: Readonly<Record<string, string>>;
}

export const ATTENTION_ACTIVITY_ACTIONS = [
  "focus",
  "select",
  "navigate",
  "edit",
  "execute",
  "approve",
  "dismiss",
  "hover",
] as const;

export type AttentionActivityAction =
  (typeof ATTENTION_ACTIVITY_ACTIONS)[number];

export interface AttentionActivityEvent {
  readonly action: AttentionActivityAction;
  readonly target: AttentionSelection;
  readonly timestamp: number;
  readonly summary?: string;
  readonly detail?: Readonly<Record<string, string>>;
}

export interface AttentionContext {
  readonly application: string;
  readonly route: string;
  readonly workspace?: {
    readonly kind: string;
    readonly id: string;
    readonly label?: string;
    readonly revision?: number;
  };
  readonly selection?: AttentionSelection;
  readonly selections?: readonly AttentionSelection[];
  readonly hover?: AttentionSelection;
  readonly history?: readonly AttentionActivityEvent[];
}

type MutableSelection = {
  kind: string;
  id: string;
  label?: string;
  detail?: Record<string, string>;
};

type MutableActivity = {
  action: AttentionActivityAction;
  target: MutableSelection;
  timestamp: number;
  summary?: string;
  detail?: Record<string, string>;
};

type MutableAttention = {
  application: string;
  route: string;
  workspace?: {
    kind: string;
    id: string;
    label?: string;
    revision?: number;
  };
  selection?: MutableSelection;
  selections?: MutableSelection[];
  hover?: MutableSelection;
  history?: MutableActivity[];
};

const AttentionContextReact = createContext<AttentionContext | null>(null);

export function AttentionProvider({
  children,
  context,
}: {
  readonly children: ReactNode;
  readonly context: AttentionContext;
}) {
  return createElement(
    AttentionContextReact.Provider,
    { value: context },
    children,
  );
}

export function useAttention(): AttentionContext | null {
  return useContext(AttentionContextReact);
}

export function formatAttentionLabel(
  attention: AttentionContext | null,
): string {
  const primary =
    attention?.selection?.label ??
    attention?.selection?.id ??
    attention?.workspace?.label ??
    "this workspace";
  const extraSelections = Math.max(0, (attention?.selections?.length ?? 0) - 1);
  return extraSelections > 0 ? `${primary} +${extraSelections}` : primary;
}

export const AttentionContextSchema = standardSchema<AttentionContext>(
  (value) => {
    const issues = validateAttentionContext(value);
    return issues.length > 0 ? issues : (value as AttentionContext);
  },
);

export function serializeAttention(
  context: AttentionContext,
  privacy: AttentionPrivacyLevel = "focused",
): string {
  const normalized = normalizeAttention(context, privacy);
  assertClosedAttention(normalized);
  let serialized = JSON.stringify(normalized);
  if (byteLength(serialized) <= MAX_SERIALIZED_BYTES) return serialized;

  warnOversizedAttention();

  while (normalized.history?.some((event) => event.action === "hover")) {
    const hoverIndex = normalized.history.findIndex(
      (event) => event.action === "hover",
    );
    normalized.history.splice(hoverIndex, 1);
    if (normalized.history.length === 0) delete normalized.history;
    serialized = JSON.stringify(normalized);
    if (byteLength(serialized) <= MAX_SERIALIZED_BYTES) return serialized;
  }

  while ((normalized.history?.length ?? 0) > 0) {
    normalized.history?.shift();
    if (normalized.history?.length === 0) delete normalized.history;
    serialized = JSON.stringify(normalized);
    if (byteLength(serialized) <= MAX_SERIALIZED_BYTES) return serialized;
  }

  delete normalized.hover;
  serialized = JSON.stringify(normalized);
  if (byteLength(serialized) <= MAX_SERIALIZED_BYTES) return serialized;

  removeOptionalSelectionFields(normalized);
  serialized = JSON.stringify(normalized);
  if (byteLength(serialized) <= MAX_SERIALIZED_BYTES) return serialized;

  const required = truncateRequiredFields(normalized);
  serialized = JSON.stringify(required);
  while (
    byteLength(serialized) > MAX_SERIALIZED_BYTES &&
    (required.selections?.length ?? 0) > 0
  ) {
    required.selections?.pop();
    if (required.selections?.length === 0) delete required.selections;
    serialized = JSON.stringify(required);
  }
  return serialized;
}

export function validateAttentionContext(
  value: unknown,
  path: readonly PropertyKey[] = [],
): StandardSchemaV1.Issue[] {
  if (!isRecord(value)) return [issue("Expected attention context", ...path)];
  const issues: StandardSchemaV1.Issue[] = [];
  if (
    !hasOnlyKeys(value, [
      "application",
      "route",
      "workspace",
      "selection",
      "selections",
      "hover",
      "history",
    ])
  )
    issues.push(issue("Unexpected attention field", ...path));
  if (typeof value.application !== "string")
    issues.push(issue("Expected a string", ...path, "application"));
  if (typeof value.route !== "string")
    issues.push(issue("Expected a string", ...path, "route"));
  if (value.workspace !== undefined)
    issues.push(...validateWorkspace(value.workspace, [...path, "workspace"]));
  if (value.selection !== undefined)
    issues.push(...validateSelection(value.selection, [...path, "selection"]));
  if (value.hover !== undefined)
    issues.push(...validateSelection(value.hover, [...path, "hover"]));
  if (value.selections !== undefined) {
    if (!Array.isArray(value.selections))
      issues.push(issue("Expected selections", ...path, "selections"));
    else
      value.selections.forEach((selection, index) =>
        issues.push(
          ...validateSelection(selection, [...path, "selections", index]),
        ),
      );
  }
  if (value.history !== undefined) {
    if (!Array.isArray(value.history))
      issues.push(issue("Expected activity history", ...path, "history"));
    else
      value.history.forEach((event, index) =>
        issues.push(...validateActivity(event, [...path, "history", index])),
      );
  }
  return issues;
}

function normalizeAttention(
  context: AttentionContext,
  privacy: AttentionPrivacyLevel,
): MutableAttention {
  const workspace = context.workspace
    ? {
        kind: context.workspace.kind,
        id: context.workspace.id,
        ...(context.workspace.revision === undefined
          ? {}
          : { revision: context.workspace.revision }),
        ...(privacy === "minimal" || context.workspace.label === undefined
          ? {}
          : { label: context.workspace.label }),
      }
    : undefined;
  const primary = context.selection
    ? normalizeSelection(context.selection, privacy !== "minimal")
    : undefined;

  if (privacy === "minimal") {
    return {
      application: context.application,
      route: context.route,
      ...(workspace ? { workspace } : {}),
      ...(primary ? { selection: primary } : {}),
    };
  }

  const selections = normalizeSelections(context.selections, primary);
  const history = normalizeHistory(
    context.history,
    privacy === "focused" ? MAX_FOCUSED_HISTORY : MAX_HISTORY,
    privacy === "expanded",
  );
  return {
    application: context.application,
    route: context.route,
    ...(workspace ? { workspace } : {}),
    ...(primary ? { selection: primary } : {}),
    ...(selections.length > 0 ? { selections } : {}),
    ...(privacy === "expanded" && context.hover
      ? { hover: normalizeSelection(context.hover, true) }
      : {}),
    ...(history.length > 0 ? { history } : {}),
  };
}

function normalizeSelections(
  selections: readonly AttentionSelection[] | undefined,
  primary: MutableSelection | undefined,
): MutableSelection[] {
  const ordered = primary
    ? [
        primary,
        ...(selections ?? []).map((item) => normalizeSelection(item, true)),
      ]
    : (selections ?? []).map((item) => normalizeSelection(item, true));
  const seen = new Set<string>();
  return ordered
    .filter((item) => {
      const key = selectionKey(item);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_SELECTIONS);
}

function normalizeHistory(
  history: readonly AttentionActivityEvent[] | undefined,
  limit: number,
  includeHover: boolean,
): MutableActivity[] {
  const semantic: MutableActivity[] = [];
  const hovers: MutableActivity[] = [];
  for (const event of history ?? []) {
    const normalized = normalizeEvent(event);
    if (normalized.action !== "hover") semantic.push(normalized);
    else if (includeHover) {
      const previous = hovers.at(-1);
      if (
        previous &&
        selectionKey(previous.target) === selectionKey(normalized.target)
      )
        hovers[hovers.length - 1] = normalized;
      else hovers.push(normalized);
    }
  }
  const retainedSemantic = semantic.slice(-limit);
  const remaining = Math.max(0, limit - retainedSemantic.length);
  const hoverLimit = Math.min(MAX_HOVER_HISTORY, remaining);
  const retainedHover = hoverLimit > 0 ? hovers.slice(-hoverLimit) : [];
  return [...retainedSemantic, ...retainedHover].sort(
    (left, right) => left.timestamp - right.timestamp,
  );
}

function normalizeEvent(event: AttentionActivityEvent): MutableActivity {
  return {
    action: event.action,
    target: normalizeSelection(event.target, true),
    timestamp: event.timestamp,
    ...(event.summary === undefined ? {} : { summary: event.summary }),
    ...(event.detail === undefined ? {} : { detail: sortRecord(event.detail) }),
  };
}

function normalizeSelection(
  selection: AttentionSelection,
  includeOptional: boolean,
): MutableSelection {
  return {
    kind: selection.kind,
    id: selection.id,
    ...(includeOptional && selection.label !== undefined
      ? { label: selection.label }
      : {}),
    ...(includeOptional && selection.detail !== undefined
      ? { detail: sortRecord(selection.detail) }
      : {}),
  };
}

function removeOptionalSelectionFields(context: MutableAttention): void {
  const selections = [
    context.selection,
    ...(context.selections ?? []),
    context.hover,
  ].filter((selection): selection is MutableSelection => Boolean(selection));
  for (const selection of selections.reverse()) {
    for (const key of Object.keys(selection.detail ?? {}).reverse()) {
      if (!selection.detail) break;
      delete selection.detail[key];
      if (Object.keys(selection.detail).length === 0) delete selection.detail;
    }
    delete selection.label;
  }
  if (context.workspace) delete context.workspace.label;
}

function truncateRequiredFields(context: MutableAttention): MutableAttention {
  return {
    application: truncateText(context.application),
    route: truncateText(context.route),
    ...(context.workspace
      ? {
          workspace: {
            kind: truncateText(context.workspace.kind),
            id: truncateText(context.workspace.id),
            ...(context.workspace.revision === undefined
              ? {}
              : { revision: context.workspace.revision }),
          },
        }
      : {}),
    ...(context.selection
      ? {
          selection: {
            kind: truncateText(context.selection.kind),
            id: truncateText(context.selection.id),
          },
        }
      : {}),
    ...(context.selections
      ? {
          selections: context.selections
            .slice(0, MAX_SELECTIONS)
            .map((item) => ({
              kind: truncateText(item.kind),
              id: truncateText(item.id),
            })),
        }
      : {}),
  };
}

function validateWorkspace(
  value: unknown,
  path: readonly PropertyKey[],
): StandardSchemaV1.Issue[] {
  if (!isRecord(value)) return [issue("Expected a workspace", ...path)];
  const issues: StandardSchemaV1.Issue[] = [];
  if (!hasOnlyKeys(value, ["kind", "id", "label", "revision"]))
    issues.push(issue("Unexpected workspace field", ...path));
  for (const key of ["kind", "id"] as const)
    if (typeof value[key] !== "string")
      issues.push(issue("Expected a string", ...path, key));
  if (value.label !== undefined && typeof value.label !== "string")
    issues.push(issue("Expected a string", ...path, "label"));
  if (
    value.revision !== undefined &&
    (typeof value.revision !== "number" || !Number.isFinite(value.revision))
  )
    issues.push(issue("Expected a finite revision", ...path, "revision"));
  return issues;
}

function validateSelection(
  value: unknown,
  path: readonly PropertyKey[],
): StandardSchemaV1.Issue[] {
  if (!isRecord(value)) return [issue("Expected a selection", ...path)];
  const issues: StandardSchemaV1.Issue[] = [];
  if (!hasOnlyKeys(value, ["kind", "id", "label", "detail"]))
    issues.push(issue("Unexpected selection field", ...path));
  for (const key of ["kind", "id"] as const)
    if (typeof value[key] !== "string")
      issues.push(issue("Expected a string", ...path, key));
  if (value.label !== undefined && typeof value.label !== "string")
    issues.push(issue("Expected a string", ...path, "label"));
  issues.push(...validateStringRecord(value.detail, [...path, "detail"]));
  return issues;
}

function validateActivity(
  value: unknown,
  path: readonly PropertyKey[],
): StandardSchemaV1.Issue[] {
  if (!isRecord(value)) return [issue("Expected activity", ...path)];
  const issues: StandardSchemaV1.Issue[] = [];
  if (
    !hasOnlyKeys(value, ["action", "target", "timestamp", "summary", "detail"])
  )
    issues.push(issue("Unexpected activity field", ...path));
  if (
    typeof value.action !== "string" ||
    !ATTENTION_ACTIVITY_ACTIONS.includes(
      value.action as AttentionActivityAction,
    )
  )
    issues.push(issue("Expected an action", ...path, "action"));
  if (typeof value.timestamp !== "number" || !Number.isFinite(value.timestamp))
    issues.push(issue("Expected a finite timestamp", ...path, "timestamp"));
  if (value.summary !== undefined && typeof value.summary !== "string")
    issues.push(issue("Expected a string", ...path, "summary"));
  issues.push(...validateSelection(value.target, [...path, "target"]));
  issues.push(...validateStringRecord(value.detail, [...path, "detail"]));
  return issues;
}

function validateStringRecord(
  value: unknown,
  path: readonly PropertyKey[],
): StandardSchemaV1.Issue[] {
  if (value === undefined) return [];
  if (
    !isRecord(value) ||
    !Object.values(value).every((item) => typeof item === "string")
  )
    return [issue("Expected string details", ...path)];
  return [];
}

function assertClosedAttention(value: unknown): void {
  const issues = validateAttentionContext(value);
  if (issues.length > 0)
    throw new Error(`Invalid attention serialization: ${issues[0]?.message}`);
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

function sortRecord(
  record: Readonly<Record<string, string>>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(record).sort(([left], [right]) => left.localeCompare(right)),
  );
}

function selectionKey(
  selection: Pick<AttentionSelection, "kind" | "id">,
): string {
  return `${selection.kind}\u0000${selection.id}`;
}

function truncateText(value: string): string {
  return value.length <= MAX_REQUIRED_FIELD_LENGTH
    ? value
    : `${value.slice(0, MAX_REQUIRED_FIELD_LENGTH - 1)}…`;
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

function warnOversizedAttention(): void {
  const isDevelopment =
    (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV === true;
  if (isDevelopment)
    console.warn(
      "Agent attention exceeded 4 KB; optional context was removed before sending.",
    );
}
