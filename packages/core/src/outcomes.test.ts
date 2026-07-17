import { describe, expect, it, vi } from "vitest";

import {
  AgentDomainOutcomeSchema,
  createDeduplicatingOutcomeDispatcher,
} from "./outcomes.js";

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

  it("does not consume an outcome id until reconciliation succeeds", async () => {
    const target = vi
      .fn()
      .mockRejectedValueOnce(new Error("temporary reconciliation failure"))
      .mockResolvedValue(undefined);
    const dispatcher = createDeduplicatingOutcomeDispatcher(target);
    const outcome = {
      id: "review:12",
      kind: "review.document.changed",
      resource: { id: "liveops", kind: "review-document", revision: 12 },
    };

    await expect(dispatcher.dispatch(outcome)).rejects.toThrow(
      "temporary reconciliation failure",
    );
    await dispatcher.dispatch(outcome);
    await dispatcher.dispatch(outcome);

    expect(target).toHaveBeenCalledTimes(2);
  });

  it("validates the bounded generic outcome envelope", async () => {
    const valid = await AgentDomainOutcomeSchema["~standard"].validate({
      id: "review:12",
      kind: "review.document.changed",
      resource: { kind: "review-document", id: "liveops", revision: 12 },
      operation: "passages.update",
      changedIds: ["preflight"],
    });
    const invalid = await AgentDomainOutcomeSchema["~standard"].validate({
      id: "review:12",
      kind: "review.document.changed",
      resource: { kind: "review-document", id: "liveops" },
      providerCredentials: { token: "secret" },
    });
    const invalidResource = await AgentDomainOutcomeSchema[
      "~standard"
    ].validate({
      id: "review:12",
      kind: "review.document.changed",
      resource: {
        kind: "review-document",
        id: "liveops",
        continuationToken: "secret",
      },
    });

    expect(valid.issues).toBeUndefined();
    expect(invalid.issues).toBeDefined();
    expect(invalidResource.issues).toBeDefined();
  });
});
