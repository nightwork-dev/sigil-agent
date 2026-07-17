import type { StandardSchemaV1 } from "@standard-schema/spec";
import type { QueryClient, QueryKey } from "@tanstack/react-query";

import {
  AgentDomainOutcomeSchema,
  createDeduplicatingOutcomeDispatcher,
  type AgentDomainOutcome,
  type AgentOutcomeDispatcher,
} from "@niwork/agent/outcomes";

export type AgentOutcomeDuplicateKindPolicy =
  | "reject"
  | "first-registered"
  | "last-registered";

export type AgentOutcomeUnhandledPolicy = "reject" | "ignore";

export interface AgentOutcomeCacheReplacement<TData> {
  readonly queryKey: QueryKey;
  readonly update: (current: TData | undefined) => TData | undefined;
}

export interface AgentOutcomeRevisionReplacement<TData>
  extends AgentOutcomeCacheReplacement<TData> {
  readonly revision: number;
  readonly readRevision: (current: TData) => number | undefined;
}

export interface AgentOutcomeReconciliationContext {
  invalidate(queryKeys: readonly QueryKey[]): Promise<void>;
  replace<TData>(replacement: AgentOutcomeCacheReplacement<TData>): void;
  replaceIfNewer<TData>(
    replacement: AgentOutcomeRevisionReplacement<TData>,
  ): void;
}

export interface AgentOutcomeReconciliationHandler {
  readonly kind: string;
  readonly schema: StandardSchemaV1<unknown, AgentDomainOutcome>;
  reconcile(
    outcome: AgentDomainOutcome,
    context: AgentOutcomeReconciliationContext,
  ): void | Promise<void>;
}

export interface ReactQueryOutcomeDispatcherOptions {
  readonly queryClient: QueryClient;
  readonly handlers: readonly AgentOutcomeReconciliationHandler[];
  readonly duplicateKindPolicy: AgentOutcomeDuplicateKindPolicy;
  readonly unhandledOutcomePolicy: AgentOutcomeUnhandledPolicy;
}

export function createReactQueryOutcomeDispatcher({
  duplicateKindPolicy,
  handlers,
  queryClient,
  unhandledOutcomePolicy,
}: ReactQueryOutcomeDispatcherOptions): AgentOutcomeDispatcher {
  const handlersByKind = registerHandlers(handlers, duplicateKindPolicy);
  const context = createReconciliationContext(queryClient);

  return createDeduplicatingOutcomeDispatcher(async (candidate) => {
    const outcome = await validateOutcome(
      AgentDomainOutcomeSchema,
      candidate,
      "core",
    );
    const handler = handlersByKind.get(outcome.kind);
    if (!handler) {
      if (unhandledOutcomePolicy === "ignore") return;
      throw new Error(`Unhandled agent domain outcome kind: ${outcome.kind}`);
    }

    const validated = await validateOutcome(
      handler.schema,
      outcome,
      `handler for ${handler.kind}`,
    );
    if (validated.kind !== handler.kind) {
      throw new Error(
        `Outcome handler for ${handler.kind} validated a mismatched kind: ${validated.kind}`,
      );
    }
    await handler.reconcile(validated, context);
  });
}

function registerHandlers(
  handlers: readonly AgentOutcomeReconciliationHandler[],
  duplicateKindPolicy: AgentOutcomeDuplicateKindPolicy,
): ReadonlyMap<string, AgentOutcomeReconciliationHandler> {
  const handlersByKind = new Map<string, AgentOutcomeReconciliationHandler>();
  for (const handler of handlers) {
    if (handler.kind.length === 0)
      throw new Error("Agent outcome handlers require a non-empty kind");

    if (handlersByKind.has(handler.kind)) {
      if (duplicateKindPolicy === "reject") {
        throw new Error(
          `Duplicate agent outcome handler kind: ${handler.kind}`,
        );
      }
      if (duplicateKindPolicy === "first-registered") continue;
    }
    handlersByKind.set(handler.kind, handler);
  }
  return handlersByKind;
}

function createReconciliationContext(
  queryClient: QueryClient,
): AgentOutcomeReconciliationContext {
  return {
    invalidate: async (queryKeys) => {
      await Promise.all(
        queryKeys.map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
    replace: ({ queryKey, update }) => {
      queryClient.setQueryData(queryKey, update);
    },
    replaceIfNewer: ({ queryKey, readRevision, revision, update }) => {
      if (!Number.isInteger(revision) || revision < 0)
        throw new Error(
          "Revision replacements require a non-negative integer",
        );
      queryClient.setQueryData(queryKey, (current: unknown) => {
        const typedCurrent = current as Parameters<typeof update>[0];
        const currentRevision =
          typedCurrent === undefined ? undefined : readRevision(typedCurrent);
        if (
          currentRevision !== undefined &&
          (!Number.isInteger(currentRevision) || currentRevision < 0)
        ) {
          throw new Error(
            "Cached resource revision must be a non-negative integer",
          );
        }
        return currentRevision !== undefined && currentRevision >= revision
          ? typedCurrent
          : update(typedCurrent);
      });
    },
  };
}

async function validateOutcome(
  schema: StandardSchemaV1<unknown, AgentDomainOutcome>,
  candidate: unknown,
  boundary: string,
): Promise<AgentDomainOutcome> {
  const result = await schema["~standard"].validate(candidate);
  if (result.issues) {
    throw new Error(
      `Invalid agent domain outcome at ${boundary} boundary: ${result.issues
        .map((issue) => issue.message)
        .join("; ")}`,
    );
  }
  return result.value;
}
