import { describe, expect, it } from "vitest";
import type { HandleMessageStreamEvent } from "eve/client";

import {
  buildEveForkSeed,
  cloneEveSessionState,
  createFreshEveSessionState,
  prepareEveForkedMessage,
} from "./session.js";

describe("Eve session persistence helpers", () => {
  it("creates fresh cursors and clones resumable state", () => {
    expect(createFreshEveSessionState()).toEqual({ streamIndex: 0 });
    expect(
      cloneEveSessionState({
        continuationToken: "server-secret",
        sessionId: "session-1",
        streamIndex: 8,
      }),
    ).toEqual({
      continuationToken: "server-secret",
      sessionId: "session-1",
      streamIndex: 8,
    });
  });

  it("derives a bounded semantic fork without copying Eve handles", () => {
    const seed = buildEveForkSeed({
      sourceThreadId: "source",
      sourceRevision: 7,
      createdAt: "2026-07-16T00:00:00.000Z",
      events: [
        userEvent("Compare the rollback paths.", "turn-1"),
        assistantEvent("Preserve reward state.", "turn-1"),
      ],
    });

    expect(seed.messages).toEqual([
      { role: "user", text: "Compare the rollback paths." },
      { role: "assistant", text: "Preserve reward state." },
    ]);
    expect(JSON.stringify(seed)).not.toContain("continuationToken");
    expect(prepareEveForkedMessage(seed, "Take the safer branch.")).toContain(
      "## New branch request\n\nTake the safer branch.",
    );
  });

  it("does not re-ingest an older hidden packet when forking a fork", () => {
    const persistedForkTurn = [
      "# Forked conversation context",
      "",
      "This is an older hidden packet.",
      "",
      "### User",
      "Original request that must not be duplicated.",
      "",
      "## New branch request",
      "",
      "Compare the revised rollback owner.",
    ].join("\n");
    const seed = buildEveForkSeed({
      sourceThreadId: "fork-one",
      sourceRevision: 3,
      createdAt: "2026-07-16T00:00:00.000Z",
      events: [
        userEvent(persistedForkTurn, "turn-2"),
        assistantEvent("The revision names operations.", "turn-2"),
      ],
    });

    expect(seed.messages).toEqual([
      { role: "user", text: "Compare the revised rollback owner." },
      { role: "assistant", text: "The revision names operations." },
    ]);
    expect(JSON.stringify(seed)).not.toContain("Original request");
  });
});

function userEvent(message: string, turnId: string): HandleMessageStreamEvent {
  return {
    type: "message.received",
    data: { message, sequence: 0, turnId },
  };
}

function assistantEvent(
  message: string,
  turnId: string,
): HandleMessageStreamEvent {
  return {
    type: "message.completed",
    data: {
      finishReason: "stop",
      message,
      sequence: 1,
      stepIndex: 0,
      turnId,
    },
  };
}
