# Contributing

## Ground rules

The boundaries are the product. Changes are reviewed against these invariants
before anything else:

- `packages/core` imports no runtime, no router, no data layer — no Eve, Gonk,
  TanStack, or persistence imports, and no runtime types laundered through
  re-export. Ask of every core type: is this shape what *any* turn runtime
  needs, or one runtime's wire format renamed?
- Public boundaries use closed unions and Standard Schema validation; unknown
  provider fields fail closed, at nested boundaries as well as top level.
- Presentation never mutates policy. Approval UI raises callbacks; consent
  persistence and "always allow" semantics belong to the host application.
- Reconciliation is not mutation: the React Query adapter never fabricates
  durable state from cache or transcripts, and raw cache authority stays
  private.
- A new runtime adapter must pass the shared conformance suite in
  `@niwork/agent` before it is considered real. See
  [`docs/HOST-INTEGRATION.md`](./docs/HOST-INTEGRATION.md).

## Working on the repo

```bash
pnpm install
pnpm -r test
pnpm -r typecheck
```

Every change lands with tests that discriminate — a regression test must fail
when the fix or guard it covers is reverted. Docs must be grounded: API names
and examples are verified against source, not memory.
