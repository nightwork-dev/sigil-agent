import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { createReactQueryOutcomeDispatcher } from "./index.js";

describe("React Query outcome reconciliation", () => {
  it("keeps product query-key ownership in the consumer resolver", async () => {
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const dispatcher = createReactQueryOutcomeDispatcher({
      queryClient,
      resolveQueryKeys: (outcome) => [
        [outcome.resource.kind, outcome.resource.id] as const,
      ],
    });

    await dispatcher.dispatch({
      id: "graph:2",
      kind: "graph.changed",
      resource: { kind: "graph", id: "main", revision: 2 },
    });

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["graph", "main"] });
  });
});
