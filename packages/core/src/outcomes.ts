export interface AgentDomainResource {
  readonly kind: string;
  readonly id: string;
  readonly revision?: number;
}

export interface AgentDomainOutcome {
  readonly id: string;
  readonly kind: string;
  readonly resource: AgentDomainResource;
  readonly operation?: string;
  readonly changedIds?: readonly string[];
  readonly deduplicate?: boolean;
}

export interface AgentOutcomeDispatcher {
  dispatch(outcome: AgentDomainOutcome): void | Promise<void>;
}

export function createDeduplicatingOutcomeDispatcher(
  dispatch: AgentOutcomeDispatcher["dispatch"],
): AgentOutcomeDispatcher {
  const observed = new Set<string>();
  return {
    async dispatch(outcome) {
      if (outcome.deduplicate !== false) {
        if (observed.has(outcome.id)) return;
        observed.add(outcome.id);
      }
      await dispatch(outcome);
    },
  };
}
