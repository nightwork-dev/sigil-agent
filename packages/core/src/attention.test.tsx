import { describe, expect, it } from "vitest";

import {
  AttentionContextSchema,
  formatAttentionLabel,
  serializeAttention,
  type AttentionActivityEvent,
  type AttentionContext,
} from "./attention.js";

describe("attention labels", () => {
  it("uses the selection, selection id, workspace, then generic fallback", () => {
    expect(formatAttentionLabel(null)).toBe("this workspace");
    expect(
      formatAttentionLabel({
        application: "test",
        route: "/",
        workspace: { kind: "doc", id: "doc-1", label: "Draft" },
      }),
    ).toBe("Draft");
    expect(
      formatAttentionLabel({
        application: "test",
        route: "/",
        selection: { kind: "node", id: "budget" },
      }),
    ).toBe("budget");
  });

  it("announces additional selected resources", () => {
    expect(
      formatAttentionLabel({
        application: "test",
        route: "/",
        selection: { kind: "node", id: "a", label: "Alpha" },
        selections: [
          { kind: "node", id: "a", label: "Alpha" },
          { kind: "node", id: "b", label: "Beta" },
          { kind: "node", id: "c", label: "Gamma" },
        ],
      }),
    ).toBe("Alpha +2");
  });
});

describe("attention serialization", () => {
  const history: AttentionActivityEvent[] = [
    {
      action: "hover",
      target: { kind: "passage", id: "hover-1" },
      timestamp: 1,
    },
    {
      action: "focus",
      target: { kind: "passage", id: "focus-1", label: "Focus" },
      timestamp: 2,
    },
    {
      action: "edit",
      target: { kind: "passage", id: "edit-1" },
      timestamp: 3,
      detail: { zeta: "last", alpha: "first" },
    },
  ];
  const context: AttentionContext = {
    application: "review",
    route: "/document",
    workspace: { kind: "document", id: "doc-1", label: "Launch plan" },
    selection: {
      kind: "passage",
      id: "selected",
      label: "Preflight",
      detail: { zeta: "last", alpha: "first" },
    },
    selections: [
      { kind: "passage", id: "selected", label: "Preflight" },
      { kind: "passage", id: "adjacent", label: "Rollback" },
    ],
    hover: { kind: "passage", id: "hover-1", label: "Hover" },
    history,
  };

  it("applies minimal, focused, and expanded privacy deliberately", () => {
    const minimal = JSON.parse(serializeAttention(context, "minimal"));
    expect(minimal).toEqual({
      application: "review",
      route: "/document",
      workspace: { kind: "document", id: "doc-1" },
      selection: { kind: "passage", id: "selected" },
    });

    const focused = JSON.parse(serializeAttention(context, "focused"));
    expect(focused.hover).toBeUndefined();
    expect(
      focused.history.map((event: AttentionActivityEvent) => event.action),
    ).toEqual(["focus", "edit"]);
    expect(focused.selection.detail).toEqual({ alpha: "first", zeta: "last" });

    const expanded = JSON.parse(serializeAttention(context, "expanded"));
    expect(expanded.hover.id).toBe("hover-1");
    expect(
      expanded.history.map((event: AttentionActivityEvent) => event.action),
    ).toEqual(["hover", "focus", "edit"]);
  });

  it("bounds focused history and limits expanded hover history", () => {
    const manyEvents: AttentionActivityEvent[] = Array.from(
      { length: 15 },
      (_, index) => ({
        action: index % 2 === 0 ? "focus" : "edit",
        target: { kind: "node", id: `semantic-${index}` },
        timestamp: index,
      }),
    );
    manyEvents.push(
      ...Array.from({ length: 6 }, (_, index) => ({
        action: "hover" as const,
        target: { kind: "node", id: `hover-${index}` },
        timestamp: 100 + index,
      })),
    );
    const focused = JSON.parse(
      serializeAttention({ ...context, history: manyEvents }, "focused"),
    );
    expect(focused.history).toHaveLength(8);
    expect(
      focused.history.every(
        (event: AttentionActivityEvent) => event.action !== "hover",
      ),
    ).toBe(true);

    const expanded = JSON.parse(
      serializeAttention({ ...context, history: manyEvents }, "expanded"),
    );
    expect(
      expanded.history.filter(
        (event: AttentionActivityEvent) => event.action === "hover",
      ),
    ).toHaveLength(2);

    const saturated = JSON.parse(
      serializeAttention(
        {
          ...context,
          history: [
            ...Array.from({ length: 40 }, (_, index) => ({
              action: "focus" as const,
              target: { kind: "node", id: `focus-${index}` },
              timestamp: index,
            })),
            ...manyEvents.filter((event) => event.action === "hover"),
          ],
        },
        "expanded",
      ),
    );
    expect(
      saturated.history.every(
        (event: AttentionActivityEvent) => event.action !== "hover",
      ),
    ).toBe(true);
  });

  it("never emits more than four kilobytes", () => {
    const huge = "x".repeat(10_000);
    const serialized = serializeAttention(
      {
        application: huge,
        route: huge,
        selection: { kind: huge, id: huge, label: huge, detail: { huge } },
        history: history.map((event) => ({ ...event, summary: huge })),
      },
      "expanded",
    );
    expect(new TextEncoder().encode(serialized).byteLength).toBeLessThanOrEqual(
      4 * 1024,
    );
  });

  it("rejects provider fields and non-string details at the boundary", async () => {
    const unknownField = await AttentionContextSchema["~standard"].validate({
      application: "review",
      route: "/",
      providerSecret: "nope",
    });
    expect("issues" in unknownField).toBe(true);

    const nestedUnknown = await AttentionContextSchema["~standard"].validate({
      application: "review",
      route: "/",
      selection: { kind: "node", id: "a", providerSecret: "nope" },
    });
    expect("issues" in nestedUnknown).toBe(true);

    const invalidDetail = await AttentionContextSchema["~standard"].validate({
      application: "review",
      route: "/",
      selection: { kind: "node", id: "a", detail: { count: 1 } },
    });
    expect("issues" in invalidDetail).toBe(true);

    const unknownAction = await AttentionContextSchema["~standard"].validate({
      application: "review",
      route: "/",
      history: [
        {
          action: "provider-custom-action",
          target: { kind: "node", id: "a" },
          timestamp: 1,
        },
      ],
    });
    expect("issues" in unknownAction).toBe(true);
  });
});
