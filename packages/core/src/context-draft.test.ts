import { beforeEach, describe, expect, it } from "vitest";

import type { AttentionContext } from "./attention.js";
import {
  ContextAttachmentSchema,
  ContextDraftPayloadSchema,
  addContextAttachment,
  addTurnContextAttachment,
  applyAttentionExclusions,
  attentionHistoryKey,
  attentionSelectionKey,
  clearTurnContextAttachments,
  createAttentionContextPreview,
  getTurnContextAttachments,
  moveTurnContextAttachment,
  resetContextDraftForTests,
  serializeAttentionDraft,
  setContextDraftScope,
  setTurnContextAttachmentRetention,
} from "./context-draft.js";

const context: AttentionContext = {
  application: "liveops-review",
  route: "/documents/launch-plan",
  workspace: { kind: "document", id: "launch-plan", label: "Launch plan" },
  selection: { kind: "passage", id: "preflight", label: "Preflight" },
  selections: [
    { kind: "passage", id: "preflight", label: "Preflight" },
    { kind: "passage", id: "rollback", label: "Rollback" },
  ],
  history: [
    {
      action: "focus",
      target: { kind: "passage", id: "preflight", label: "Preflight" },
      timestamp: 1,
    },
    {
      action: "edit",
      target: { kind: "passage", id: "rollback", label: "Rollback" },
      timestamp: 2,
    },
  ],
};

describe("context drafts", () => {
  beforeEach(() => resetContextDraftForTests());

  it("removes an excluded selection and activity about that target", () => {
    const result = applyAttentionExclusions(context, [
      attentionSelectionKey(context.selections![0]!),
    ]);
    expect(result.selection?.id).toBe("rollback");
    expect(result.selections?.map((item) => item.id)).toEqual(["rollback"]);
    expect(result.history?.map((item) => item.target.id)).toEqual(["rollback"]);
  });

  it("can exclude one history entry without excluding its selection", () => {
    const result = applyAttentionExclusions(context, [
      attentionHistoryKey(context.history![1]!),
    ]);
    expect(result.selections).toHaveLength(2);
    expect(result.history?.map((item) => item.timestamp)).toEqual([1]);
  });

  it("previews the exact serialized payload and reports its size", () => {
    addTurnContextAttachment({
      kind: "passage",
      id: "definitions",
      label: "Definitions",
      detail: { section: "Tournament launch" },
    });
    const preview = createAttentionContextPreview(context, "expanded");
    expect(JSON.parse(preview.formatted)).toEqual(
      JSON.parse(preview.serialized),
    );
    expect(preview.byteLength).toBe(
      new TextEncoder().encode(preview.serialized).byteLength,
    );
    expect(preview.estimatedTokens).toBe(Math.ceil(preview.byteLength / 4));
    expect(preview.summary).toContain("2 selections");
    expect(preview.summary).toContain("1 attachment");
  });

  it("supports ordered turn and session attachments", () => {
    addTurnContextAttachment({ kind: "passage", id: "a", label: "A" });
    addTurnContextAttachment({ kind: "passage", id: "b", label: "B" });
    moveTurnContextAttachment("selection:passage:b", -1);
    expect(getTurnContextAttachments().map((item) => item.resource.id)).toEqual(
      ["b", "a"],
    );
    setTurnContextAttachmentRetention("selection:passage:b", "session");
    clearTurnContextAttachments();
    expect(getTurnContextAttachments().map((item) => item.resource.id)).toEqual(
      ["b"],
    );
  });

  it("isolates draft state by scope", () => {
    addTurnContextAttachment({
      kind: "passage",
      id: "default",
      label: "Default",
    });
    setContextDraftScope("thread-2");
    expect(getTurnContextAttachments()).toEqual([]);
    addTurnContextAttachment({ kind: "passage", id: "other", label: "Other" });
    setContextDraftScope("default");
    expect(getTurnContextAttachments()[0]?.resource.id).toBe("default");
  });

  it("accepts semantic-fork and agent-requested attachment provenance", () => {
    addContextAttachment({
      id: "fork:thread-1:4",
      source: "semantic-fork",
      inclusion: "automatic",
      resource: { kind: "thread-revision", id: "thread-1:4" },
      label: "Fork point",
      retention: "session",
    });
    addContextAttachment({
      id: "agent:outline",
      source: "agent-requested",
      inclusion: "agent-requested",
      resource: { kind: "document-section", id: "outline" },
      label: "Document outline",
      retention: "turn",
    });
    expect(getTurnContextAttachments().map((item) => item.source)).toEqual([
      "semantic-fork",
      "agent-requested",
    ]);
  });

  it("applies privacy to attachment labels and summaries", () => {
    addContextAttachment({
      id: "annotation:1",
      source: "application-selection",
      inclusion: "user-added",
      resource: { kind: "annotation", id: "annotation-1" },
      label: "Sensitive reviewer note",
      summary: "Private summary",
      retention: "turn",
    });
    const minimal = JSON.parse(serializeAttentionDraft(context, "minimal"));
    expect(minimal.attachments[0].label).toBe("annotation-1");
    expect(minimal.attachments[0].summary).toBeUndefined();
  });

  it("limits attachments and serialized payload size", () => {
    for (let index = 0; index < 9; index += 1) {
      addContextAttachment({
        id: `attachment-${index}`,
        source: "application-selection",
        inclusion: "user-added",
        resource: { kind: "passage", id: `passage-${index}` },
        label: `Passage ${index}`,
        summary: "x".repeat(2_000),
        retention: "turn",
      });
    }
    expect(getTurnContextAttachments()).toHaveLength(6);
    const serialized = serializeAttentionDraft(context, "expanded");
    expect(new TextEncoder().encode(serialized).byteLength).toBeLessThanOrEqual(
      8 * 1024,
    );
  });

  it("keeps attachment and draft schemas closed", async () => {
    const invalidAttachment = await ContextAttachmentSchema[
      "~standard"
    ].validate({
      id: "a",
      source: "application-selection",
      inclusion: "user-added",
      resource: { kind: "passage", id: "a", providerSecret: "nope" },
      label: "A",
      retention: "turn",
      providerSecret: "nope",
    });
    expect("issues" in invalidAttachment).toBe(true);

    const invalidPayload = await ContextDraftPayloadSchema[
      "~standard"
    ].validate({
      application: "review",
      route: "/",
      providerSecret: "nope",
    });
    expect("issues" in invalidPayload).toBe(true);
  });
});
