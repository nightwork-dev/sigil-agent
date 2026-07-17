# sigil-agent

Embedded-agent contracts, runtime adapters, and owned-source Sigil UI. See
[`README.md`](./README.md) for the package overview and
[`docs/HOST-INTEGRATION.md`](./docs/HOST-INTEGRATION.md) for the full host
contract. `AGENTS.md` is a relative symlink to this file — edit this file,
not that one.

## Repo layout

```
packages/
  core/         @niwork/agent — runtime-neutral contracts, providers, attention, outcomes, catalog, conformance
  eve/          @niwork/agent-eve — Eve runtime adapter
  react-query/  @niwork/agent-react-query — outcome reconciliation adapter
  gonk/         @niwork/agent-gonk — authenticated Gonk MCP tool adapter
registry/       @sigil/agent-registry-source — owned-source installable HUD components (private, not published)
docs/
  HOST-INTEGRATION.md   the host contract and wiring order
  specs/                ratified design decisions
```

pnpm workspace (`pnpm-workspace.yaml`): `packages/*` and `registry`.

## Neutrality invariants

`@niwork/agent` (`packages/core`) must not import Eve, Gonk, TanStack Router,
React Query, or product persistence. Runtime adapters translate into its
public contracts; applications compose and persist. Check before merging any
change to `packages/core`:

```bash
rg -n 'from "(eve|@gonk|@tanstack/react-router|@tanstack/react-query)' packages/core/src
```

A clean check exits 1 (no matches). `AgentSendInput.clientContext` is an
opaque, application-serialized string — adapters transport it, they never
parse or normalize it. Reconciliation (`@niwork/agent-react-query`) invalidates
or replaces cached reads; it never performs the underlying write. Client
metadata (`AgentCapabilityCatalog`, `AttentionContext`, outcome payloads) is
display-only and never carries authorization or consent policy. See
[`docs/HOST-INTEGRATION.md`](./docs/HOST-INTEGRATION.md) and
[`docs/specs/`](./docs/specs/) for the full rulings behind these rules.

## Tests and typecheck

Each package has its own `test` and `typecheck` script (vitest, `tsc
--noEmit`); the root aggregates them via Turborepo-less `pnpm -r`:

```bash
pnpm test        # pnpm -r test — vitest run in every package, plus registry's smoke test
pnpm typecheck    # pnpm -r typecheck — tsc --noEmit in every package
```

`registry`'s `test` script also runs `pnpm smoke:registry`
(`registry/scripts/smoke-registry-contract.mjs`), which verifies
`registry.json`'s install contract and the installed import surface — it does
not carry a local `FloatingDock` shim or a sibling-worktree dependency, by
design (see `registry/README.md`).

Run a single package's checks by `cd`-ing into it, or `pnpm --filter
@niwork/agent test`.

## Adapter conformance

Any new runtime adapter (a package analogous to `@niwork/agent-eve`) should run
`runAgentRuntimeConformance` from `@niwork/agent/conformance` against a test
fixture before shipping — see "Conformance suite" in
[`docs/HOST-INTEGRATION.md`](./docs/HOST-INTEGRATION.md) for the mechanism and
`packages/eve/src/index.test.ts` for the reference invocation.

## Release/publish

No `publish`/`release` script exists in any `package.json` yet. Packages are
versioned in their own `package.json` (`@niwork/agent`, `@niwork/agent-eve`,
`@niwork/agent-react-query` at `0.1.0`; `@niwork/agent-gonk` at `0.1.2`) and
published to a configured npm registry by hand (a local Verdaccio instance
at `localhost:4873` during development). `registry`
(`@sigil/agent-registry-source`) is `"private": true` and is never published
as an npm package; it is distributed only through the Sigil Design
registry's `registry.json` install contract.

## Specs

[`docs/specs/`](./docs/specs/) records ratified design decisions:
`AGENT-UI-PROTOCOL-DECISION.md` (AI SDK UI vs. AG-UI), `CONTEXT-CONSUMER-
PROFILE.md`, `RETRIEVAL-CONSUMER-PROFILE.md`, `SKILLS-CONSUMER-PROFILE.md`.
Read the relevant spec before changing behavior it covers rather than
re-deriving the decision from code. The executed manifest that split these
profiles out of Gonk's consumer-spec is retained locally as program history.
