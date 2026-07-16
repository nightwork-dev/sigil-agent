import type { QueryClient, QueryKey } from "@tanstack/react-query";

import {
  createDeduplicatingOutcomeDispatcher,
  type AgentDomainOutcome,
  type AgentOutcomeDispatcher,
} from "@sigil/agent/outcomes";

export type AgentOutcomeQueryResolver = (
  outcome: AgentDomainOutcome,
) => readonly QueryKey[];

export function createReactQueryOutcomeDispatcher({
  queryClient,
  resolveQueryKeys,
}: {
  queryClient: QueryClient;
  resolveQueryKeys: AgentOutcomeQueryResolver;
}): AgentOutcomeDispatcher {
  return createDeduplicatingOutcomeDispatcher(async (outcome) => {
    await Promise.all(
      resolveQueryKeys(outcome).map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
  });
}
