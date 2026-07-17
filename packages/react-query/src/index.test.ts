import type { StandardSchemaV1 } from "@standard-schema/spec";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import {
  createReactQueryOutcomeDispatcher,
  type AgentOutcomeReconciliationHandler,
} from "./index.js";
import {
  AgentDomainOutcomeSchema,
  type AgentDomainOutcome,
} from "@niwork/agent/outcomes";

function handler(
  kind: string,
  reconcile: AgentOutcomeReconciliationHandler["reconcile"],
  schema: StandardSchemaV1<unknown, AgentDomainOutcome> =
    AgentDomainOutcomeSchema,
): AgentOutcomeReconciliationHandler {
  return { kind, reconcile, schema };
}

function dispatcher(
  queryClient: QueryClient,
  handlers: readonly AgentOutcomeReconciliationHandler[],
  overrides: Partial<{
    duplicateKindPolicy: "reject" | "first-registered" | "last-registered";
    unhandledOutcomePolicy: "reject" | "ignore";
  }> = {},
) {
  return createReactQueryOutcomeDispatcher({
    queryClient,
    handlers,
    duplicateKindPolicy: overrides.duplicateKindPolicy ?? "reject",
    unhandledOutcomePolicy: overrides.unhandledOutcomePolicy ?? "reject",
  });
}

describe("React Query outcome reconciliation", () => {
  it("keeps invalidation ownership in a validated application handler", async () => {
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const outcomes = dispatcher(queryClient, [
      handler("graph.changed", async (outcome, context) => {
        await context.invalidate([
          [outcome.resource.kind, outcome.resource.id],
        ]);
      }),
    ]);

    await outcomes.dispatch({
      id: "graph:2",
      kind: "graph.changed",
      resource: { kind: "graph", id: "main", revision: 2 },
    });

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["graph", "main"] });
  });

  it("supports application-owned revision-guarded cache replacement", async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(["review", "liveops"], {
      title: "Current",
      revision: 4,
    });
    const outcomes = dispatcher(queryClient, [
      handler("review.changed", (outcome, context) => {
        context.replaceIfNewer<{ title: string; revision: number }>({
          queryKey: ["review", outcome.resource.id],
          revision: outcome.resource.revision!,
          readRevision: (current) => current.revision,
          update: () => ({
            title: `Revision ${outcome.resource.revision}`,
            revision: outcome.resource.revision!,
          }),
        });
      }),
    ]);

    await outcomes.dispatch({
      id: "review:3",
      kind: "review.changed",
      resource: { kind: "review-document", id: "liveops", revision: 3 },
    });
    expect(queryClient.getQueryData(["review", "liveops"])).toEqual({
      title: "Current",
      revision: 4,
    });

    await outcomes.dispatch({
      id: "review:5",
      kind: "review.changed",
      resource: { kind: "review-document", id: "liveops", revision: 5 },
    });
    expect(queryClient.getQueryData(["review", "liveops"])).toEqual({
      title: "Revision 5",
      revision: 5,
    });
  });

  it("rejects malformed runtime outcomes before selecting a handler", async () => {
    const queryClient = new QueryClient();
    const reconcile = vi.fn();
    const outcomes = dispatcher(queryClient, [
      handler("review.changed", reconcile),
    ]);

    await expect(
      outcomes.dispatch({
        id: "review:2",
        kind: "review.changed",
        resource: {
          kind: "review-document",
          id: "liveops",
          continuationToken: "must-not-cross-the-boundary",
        },
      } as never),
    ).rejects.toThrow("Invalid agent domain outcome at core boundary");
    expect(reconcile).not.toHaveBeenCalled();
  });

  it("requires the application handler schema to validate the matching kind", async () => {
    const queryClient = new QueryClient();
    const reconcile = vi.fn();
    const mismatchedSchema: StandardSchemaV1<unknown, AgentDomainOutcome> = {
      "~standard": {
        version: 1,
        vendor: "test",
        validate: () => ({
          value: {
            id: "wrong:1",
            kind: "wrong.changed",
            resource: { kind: "wrong", id: "1" },
          },
        }),
      },
    };
    const outcomes = dispatcher(queryClient, [
      handler("review.changed", reconcile, mismatchedSchema),
    ]);

    await expect(
      outcomes.dispatch({
        id: "review:1",
        kind: "review.changed",
        resource: { kind: "review-document", id: "liveops" },
      }),
    ).rejects.toThrow("validated a mismatched kind");
    expect(reconcile).not.toHaveBeenCalled();
  });

  it("does not reconcile an outcome rejected by the application schema", async () => {
    const queryClient = new QueryClient();
    const reconcile = vi.fn();
    const reviewSchema: StandardSchemaV1<unknown, AgentDomainOutcome> = {
      "~standard": {
        version: 1,
        vendor: "review-app",
        validate: (candidate) => {
          const outcome = candidate as AgentDomainOutcome;
          return outcome.resource.kind === "review-document"
            ? { value: outcome }
            : {
                issues: [
                  {
                    message: "Expected a review document",
                    path: ["resource", "kind"],
                  },
                ],
              };
        },
      },
    };
    const outcomes = dispatcher(queryClient, [
      handler("review.changed", reconcile, reviewSchema),
    ]);

    await expect(
      outcomes.dispatch({
        id: "review:1",
        kind: "review.changed",
        resource: { kind: "graph", id: "main" },
      }),
    ).rejects.toThrow("Expected a review document");
    expect(reconcile).not.toHaveBeenCalled();
  });

  it("applies explicit duplicate-kind and unhandled-outcome policies", async () => {
    const queryClient = new QueryClient();
    const first = vi.fn();
    const last = vi.fn();

    expect(() =>
      dispatcher(queryClient, [
        handler("review.changed", first),
        handler("review.changed", last),
      ]),
    ).toThrow("Duplicate agent outcome handler kind");

    const lastWins = dispatcher(
      queryClient,
      [handler("review.changed", first), handler("review.changed", last)],
      { duplicateKindPolicy: "last-registered" },
    );
    await lastWins.dispatch({
      id: "review:1",
      kind: "review.changed",
      resource: { kind: "review-document", id: "liveops" },
    });
    expect(first).not.toHaveBeenCalled();
    expect(last).toHaveBeenCalledOnce();

    const rejected = dispatcher(queryClient, []);
    await expect(
      rejected.dispatch({
        id: "unknown:1",
        kind: "product.open-kind",
        resource: { kind: "product", id: "1" },
      }),
    ).rejects.toThrow("Unhandled agent domain outcome kind");

    const ignored = dispatcher(queryClient, [], {
      unhandledOutcomePolicy: "ignore",
    });
    await expect(
      ignored.dispatch({
        id: "unknown:2",
        kind: "product.open-kind",
        resource: { kind: "product", id: "2" },
      }),
    ).resolves.toBeUndefined();
  });

  it("retries an outcome when reconciliation fails transiently", async () => {
    const queryClient = new QueryClient();
    const invalidate = vi
      .spyOn(queryClient, "invalidateQueries")
      .mockRejectedValueOnce(new Error("temporary invalidation failure"))
      .mockResolvedValue(undefined);
    const outcomes = dispatcher(queryClient, [
      handler("review.changed", (_outcome, context) =>
        context.invalidate([["review", "document"]]),
      ),
    ]);
    const outcome = {
      id: "review:3",
      kind: "review.changed",
      resource: { kind: "review-document", id: "liveops", revision: 3 },
    };

    await expect(outcomes.dispatch(outcome)).rejects.toThrow(
      "temporary invalidation failure",
    );
    await outcomes.dispatch(outcome);
    await outcomes.dispatch(outcome);

    expect(invalidate).toHaveBeenCalledTimes(2);
  });
});
