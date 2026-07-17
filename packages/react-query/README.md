# @sigil/agent-react-query

Routes validated `@sigil/agent` domain outcomes through an
application-owned handler registry, with explicit duplicate-kind and
unhandled-outcome policy, into React Query cache invalidation or
revision-guarded replacement. It never exposes raw cache authority to the
agent — every write goes through a handler the host wrote and registered.

## Install

```bash
pnpm add @sigil/agent-react-query
```

Published at `0.1.x` to the local Verdaccio registry (`localhost:4873`).
Requires `@sigil/agent` and `@tanstack/react-query` (`^5.0.0`) as siblings.

## API surface

- `createReactQueryOutcomeDispatcher(options)` — builds an
  `AgentOutcomeDispatcher` (from `@sigil/agent/outcomes`).
  `options`:
  - `queryClient` — the `QueryClient` to reconcile against.
  - `handlers` — `AgentOutcomeReconciliationHandler[]`, one per outcome
    `kind`.
  - `duplicateKindPolicy` — `"reject" | "first-registered" |
    "last-registered"`, what happens when two handlers register the same
    `kind`.
  - `unhandledOutcomePolicy` — `"reject" | "ignore"`, what happens when an
    outcome's `kind` has no registered handler.
- `AgentOutcomeReconciliationHandler` — `{ kind, schema, reconcile(outcome,
  context) }`. `schema` is a Standard Schema that must accept the outcome
  and re-validate it narrows to `handler.kind` (a mismatch throws).
- `AgentOutcomeReconciliationContext` — passed to `reconcile()`:
  - `invalidate(queryKeys)` — `Promise<void>`, invalidates one or more query
    keys.
  - `replace(replacement)` — unconditional `queryClient.setQueryData`.
  - `replaceIfNewer(replacement)` — revision-guarded replace: takes
    `revision` and `readRevision(current)`, and only applies `update` if the
    cached resource's revision is older than the incoming one (or absent).
- `AgentOutcomeCacheReplacement<TData>`, `AgentOutcomeRevisionReplacement<TData>`
  — the shapes `replace`/`replaceIfNewer` take.
- `AgentOutcomeDuplicateKindPolicy`, `AgentOutcomeUnhandledPolicy` — the
  policy string unions above.

Outcomes are deduplicated by `id` before dispatch (via
`createDeduplicatingOutcomeDispatcher` from core) unless the outcome sets
`deduplicate: false`.

## Example

Grounded in Sigil Chat's `agent-domain-outcomes.tsx`
(`sigil-chat/apps/web/src/lib/agent-domain-outcomes.tsx:16-50`), which
registers one handler and invalidates a detail query on a document-changed
outcome:

```tsx
import type { AgentDomainOutcome } from "@sigil/agent/outcomes"
import {
  createReactQueryOutcomeDispatcher,
  type AgentOutcomeReconciliationHandler,
} from "@sigil/agent-react-query"
import { useQueryClient } from "@tanstack/react-query"

const reviewDocumentChangedHandler: AgentOutcomeReconciliationHandler = {
  kind: "review.document.changed",
  schema: {
    "~standard": {
      version: 1,
      vendor: "sigil-chat",
      validate(value) {
        const outcome = value as AgentDomainOutcome
        if (outcome?.kind !== "review.document.changed") {
          return { issues: [{ message: "Expected a review document outcome" }] }
        }
        return { value: outcome }
      },
    },
  },
  reconcile: async (outcome, context) => {
    await context.invalidate([reviewDocumentKeys.detail(outcome.resource.id)])
  },
}

function useOutcomeDispatcher() {
  const queryClient = useQueryClient()
  return createReactQueryOutcomeDispatcher({
    queryClient,
    handlers: [reviewDocumentChangedHandler],
    duplicateKindPolicy: "reject",
    unhandledOutcomePolicy: "ignore",
  })
}
```

## Boundary rules

- **Reconciliation is not mutation.** A handler's `reconcile()` invalidates
  or replaces cached reads of a resource a tool already changed server-side;
  it never performs the write itself.
- **The agent cannot address the cache directly.** Handlers are registered
  by the host, keyed by `kind`; an outcome with an unregistered `kind` is
  rejected or ignored per `unhandledOutcomePolicy` — it never falls through
  to an implicit cache write.
- **`replaceIfNewer` exists so late-arriving outcomes can't stomp fresher
  reads** — always prefer it over `replace` when the resource carries a
  revision.

See [`../../docs/HOST-INTEGRATION.md`](../../docs/HOST-INTEGRATION.md) for
where this dispatcher fits in the overall host wiring order.
