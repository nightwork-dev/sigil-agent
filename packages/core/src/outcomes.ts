import type { StandardSchemaV1 } from "@standard-schema/spec";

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

export const AgentDomainOutcomeSchema: StandardSchemaV1<
  unknown,
  AgentDomainOutcome
> = {
  "~standard": {
    version: 1,
    vendor: "sigil-agent",
    validate(value) {
      if (!isRecord(value))
        return { issues: [{ message: "Expected an agent domain outcome" }] };
      const issues: StandardSchemaV1.Issue[] = [];
      if (typeof value.id !== "string" || value.id.length === 0)
        issues.push({ message: "Expected an outcome id", path: ["id"] });
      if (typeof value.kind !== "string" || value.kind.length === 0)
        issues.push({ message: "Expected an outcome kind", path: ["kind"] });
      if (
        !isRecord(value.resource) ||
        typeof value.resource.kind !== "string" ||
        typeof value.resource.id !== "string" ||
        (value.resource.revision !== undefined &&
          (!Number.isInteger(value.resource.revision) ||
            (value.resource.revision as number) < 0))
      )
        issues.push({
          message: "Expected a domain resource",
          path: ["resource"],
        });
      if (value.operation !== undefined && typeof value.operation !== "string")
        issues.push({ message: "Expected an operation", path: ["operation"] });
      if (
        value.changedIds !== undefined &&
        (!Array.isArray(value.changedIds) ||
          !value.changedIds.every((id) => typeof id === "string"))
      )
        issues.push({ message: "Expected changed ids", path: ["changedIds"] });
      if (
        value.deduplicate !== undefined &&
        typeof value.deduplicate !== "boolean"
      )
        issues.push({ message: "Expected a boolean", path: ["deduplicate"] });
      if (!hasOnlyKeys(value, OUTCOME_KEYS))
        issues.push({ message: "Unexpected outcome field" });
      if (
        isRecord(value.resource) &&
        !hasOnlyKeys(value.resource, RESOURCE_KEYS)
      )
        issues.push({
          message: "Unexpected resource field",
          path: ["resource"],
        });
      return issues.length > 0
        ? { issues }
        : { value: value as unknown as AgentDomainOutcome };
    },
  },
};

export function createDeduplicatingOutcomeDispatcher(
  dispatch: AgentOutcomeDispatcher["dispatch"],
): AgentOutcomeDispatcher {
  const observed = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();
  return {
    async dispatch(outcome) {
      if (outcome.deduplicate === false) return dispatch(outcome);
      if (observed.has(outcome.id)) return;

      const pending = inFlight.get(outcome.id);
      if (pending) return pending;

      const operation = Promise.resolve(dispatch(outcome))
        .then(() => {
          observed.add(outcome.id);
        })
        .finally(() => {
          inFlight.delete(outcome.id);
        });
      inFlight.set(outcome.id, operation);
      return operation;
    },
  };
}

const OUTCOME_KEYS = new Set([
  "id",
  "kind",
  "resource",
  "operation",
  "changedIds",
  "deduplicate",
]);
const RESOURCE_KEYS = new Set(["kind", "id", "revision"]);

function hasOnlyKeys(
  value: Record<string, unknown>,
  allowed: ReadonlySet<string>,
): boolean {
  return Object.keys(value).every((key) => allowed.has(key));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
