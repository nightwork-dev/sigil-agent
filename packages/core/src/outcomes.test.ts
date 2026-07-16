import { describe, expect, it, vi } from "vitest";

import { createDeduplicatingOutcomeDispatcher } from "./outcomes.js";

describe("domain outcome dispatch", () => {
  it("deduplicates stable outcomes without knowing product query keys", async () => {
    const target = vi.fn();
    const dispatcher = createDeduplicatingOutcomeDispatcher(target);
    const outcome = {
      id: "review:12",
      kind: "review.document.changed",
      resource: { id: "liveops", kind: "review-document", revision: 12 },
    };

    await dispatcher.dispatch(outcome);
    await dispatcher.dispatch(outcome);

    expect(target).toHaveBeenCalledOnce();
  });
});
