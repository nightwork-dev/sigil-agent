import { describe, expect, it } from "vitest";

import {
  appendBoundedActivity,
  createAttentionTelemetryState,
  reduceAttentionTelemetry,
} from "./attention-telemetry.js";
import type { AttentionActivityEvent } from "./attention.js";

function event(
  action: AttentionActivityEvent["action"],
  id: string,
  timestamp: number,
): AttentionActivityEvent {
  return {
    action,
    target: { kind: "node", id },
    timestamp,
  };
}

describe("attention telemetry", () => {
  it("deduplicates hover targets and retains at most two hover events", () => {
    const history = [
      event("hover", "a", 1),
      event("hover", "b", 2),
      event("hover", "a", 3),
      event("hover", "c", 4),
    ].reduce(
      (current, next) => appendBoundedActivity(current, next),
      [] as AttentionActivityEvent[],
    );
    expect(history.map((item) => item.target.id)).toEqual(["a", "c"]);
  });

  it("drops hover before semantic activity when the history is full", () => {
    const history = [event("focus", "a", 1), event("hover", "h", 2)];
    expect(appendBoundedActivity(history, event("edit", "b", 3), 2)).toEqual([
      event("focus", "a", 1),
      event("edit", "b", 3),
    ]);
  });

  it("tracks multi-selection, semantic activity, and hover state", () => {
    let state = createAttentionTelemetryState();
    state = reduceAttentionTelemetry(state, {
      type: "select",
      target: { kind: "node", id: "a" },
      mode: "replace",
      event: event("select", "a", 1),
    });
    state = reduceAttentionTelemetry(state, {
      type: "select",
      target: { kind: "node", id: "b" },
      mode: "toggle",
      event: event("select", "b", 2),
    });
    state = reduceAttentionTelemetry(state, {
      type: "record",
      event: event("edit", "b", 3),
    });
    state = reduceAttentionTelemetry(state, {
      type: "hover",
      target: { kind: "node", id: "c" },
      event: event("hover", "c", 4),
    });
    expect(state.selections.map((selection) => selection.id)).toEqual([
      "b",
      "a",
    ]);
    expect(state.history.map((item) => item.action)).toEqual([
      "select",
      "select",
      "edit",
      "hover",
    ]);
    expect(state.hover?.id).toBe("c");
    expect(
      reduceAttentionTelemetry(state, { type: "end-hover" }).hover,
    ).toBeUndefined();
  });
});
