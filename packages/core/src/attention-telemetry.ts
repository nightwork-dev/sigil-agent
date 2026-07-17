import { useCallback, useEffect, useReducer, useRef } from "react";

import type {
  AttentionActivityAction,
  AttentionActivityEvent,
  AttentionSelection,
} from "./attention.js";

const DEFAULT_HOVER_DELAY_MS = 500;
const DEFAULT_HISTORY_LIMIT = 40;

export interface RecordAttentionActivityOptions {
  readonly timestamp?: number;
  readonly summary?: string;
  readonly detail?: Readonly<Record<string, string>>;
}

export interface UseAttentionTelemetryOptions {
  readonly initialSelections?: readonly AttentionSelection[];
  readonly hoverDelayMs?: number;
  readonly historyLimit?: number;
}

export interface AttentionTelemetryState {
  readonly selections: readonly AttentionSelection[];
  readonly hover?: AttentionSelection;
  readonly history: readonly AttentionActivityEvent[];
}

export type AttentionTelemetryAction =
  | {
      readonly type: "select";
      readonly target: AttentionSelection;
      readonly mode: "replace" | "toggle";
      readonly event: AttentionActivityEvent;
      readonly historyLimit?: number;
    }
  | {
      readonly type: "record";
      readonly event: AttentionActivityEvent;
      readonly historyLimit?: number;
    }
  | {
      readonly type: "hover";
      readonly target: AttentionSelection;
      readonly event: AttentionActivityEvent;
      readonly historyLimit?: number;
    }
  | { readonly type: "end-hover" }
  | { readonly type: "clear-selections" }
  | { readonly type: "clear-history" };

export function createAttentionTelemetryState(
  initialSelections: readonly AttentionSelection[] = [],
): AttentionTelemetryState {
  return {
    selections: deduplicateTargets(initialSelections),
    history: [],
  };
}

export function reduceAttentionTelemetry(
  state: AttentionTelemetryState,
  action: AttentionTelemetryAction,
): AttentionTelemetryState {
  switch (action.type) {
    case "select": {
      const exists = state.selections.some((item) =>
        sameAttentionTarget(item, action.target),
      );
      const selections =
        action.mode === "replace"
          ? [action.target]
          : exists
            ? state.selections.filter(
                (item) => !sameAttentionTarget(item, action.target),
              )
            : [action.target, ...state.selections];
      return {
        ...state,
        selections,
        history: appendBoundedActivity(
          state.history,
          action.event,
          action.historyLimit,
        ),
      };
    }
    case "record":
      return {
        ...state,
        history: appendBoundedActivity(
          state.history,
          action.event,
          action.historyLimit,
        ),
      };
    case "hover":
      return {
        ...state,
        hover: action.target,
        history: appendBoundedActivity(
          state.history,
          action.event,
          action.historyLimit,
        ),
      };
    case "end-hover": {
      const { hover: _hover, ...withoutHover } = state;
      return withoutHover;
    }
    case "clear-selections":
      return { ...state, selections: [] };
    case "clear-history":
      return { ...state, history: [] };
  }
}

export function useAttentionTelemetry({
  initialSelections = [],
  hoverDelayMs = DEFAULT_HOVER_DELAY_MS,
  historyLimit = DEFAULT_HISTORY_LIMIT,
}: UseAttentionTelemetryOptions = {}) {
  const [state, dispatch] = useReducer(
    reduceAttentionTelemetry,
    initialSelections,
    createAttentionTelemetryState,
  );
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const hoverTarget = useRef<AttentionSelection | undefined>(undefined);

  useEffect(
    () => () => {
      if (hoverTimer.current) clearTimeout(hoverTimer.current);
    },
    [],
  );

  const recordActivity = useCallback(
    (
      action: AttentionActivityAction,
      target: AttentionSelection,
      options: RecordAttentionActivityOptions = {},
    ) => {
      dispatch({
        type: "record",
        event: createActivity(action, target, options),
        historyLimit,
      });
    },
    [historyLimit],
  );

  const select = useCallback(
    (target: AttentionSelection) => {
      dispatch({
        type: "select",
        target,
        mode: "replace",
        event: createActivity("select", target),
        historyLimit,
      });
    },
    [historyLimit],
  );

  const toggleSelection = useCallback(
    (target: AttentionSelection) => {
      dispatch({
        type: "select",
        target,
        mode: "toggle",
        event: createActivity("select", target),
        historyLimit,
      });
    },
    [historyLimit],
  );

  const clearSelections = useCallback(
    () => dispatch({ type: "clear-selections" }),
    [],
  );

  const beginHover = useCallback(
    (target: AttentionSelection) => {
      if (hoverTimer.current) clearTimeout(hoverTimer.current);
      hoverTarget.current = target;
      hoverTimer.current = setTimeout(() => {
        if (
          !hoverTarget.current ||
          !sameAttentionTarget(hoverTarget.current, target)
        )
          return;
        dispatch({
          type: "hover",
          target,
          event: createActivity("hover", target),
          historyLimit,
        });
      }, hoverDelayMs);
    },
    [historyLimit, hoverDelayMs],
  );

  const endHover = useCallback((target?: AttentionSelection) => {
    if (
      target &&
      hoverTarget.current &&
      !sameAttentionTarget(target, hoverTarget.current)
    )
      return;
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = undefined;
    hoverTarget.current = undefined;
    dispatch({ type: "end-hover" });
  }, []);

  const clearHistory = useCallback(
    () => dispatch({ type: "clear-history" }),
    [],
  );

  return {
    selection: state.selections[0],
    selections: state.selections,
    hover: state.hover,
    history: state.history,
    select,
    toggleSelection,
    clearSelections,
    beginHover,
    endHover,
    recordActivity,
    clearHistory,
  };
}

export function appendBoundedActivity(
  history: readonly AttentionActivityEvent[],
  event: AttentionActivityEvent,
  limit = DEFAULT_HISTORY_LIMIT,
): AttentionActivityEvent[] {
  const withoutDuplicateHover =
    event.action === "hover"
      ? history.filter(
          (item) =>
            item.action !== "hover" ||
            !sameAttentionTarget(item.target, event.target),
        )
      : [...history];
  const next = [...withoutDuplicateHover, event];
  const hoverIndexes = next
    .map((item, index) => (item.action === "hover" ? index : -1))
    .filter((index) => index >= 0);
  for (const index of hoverIndexes.slice(0, -2).reverse())
    next.splice(index, 1);
  while (next.length > Math.max(0, limit)) {
    const firstHover = next.findIndex((item) => item.action === "hover");
    next.splice(firstHover >= 0 ? firstHover : 0, 1);
  }
  return next;
}

export function sameAttentionTarget(
  left: AttentionSelection,
  right: AttentionSelection,
): boolean {
  return left.kind === right.kind && left.id === right.id;
}

function createActivity(
  action: AttentionActivityAction,
  target: AttentionSelection,
  {
    timestamp = Date.now(),
    summary,
    detail,
  }: RecordAttentionActivityOptions = {},
): AttentionActivityEvent {
  return {
    action,
    target,
    timestamp,
    ...(summary === undefined ? {} : { summary }),
    ...(detail === undefined ? {} : { detail }),
  };
}

function deduplicateTargets(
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
