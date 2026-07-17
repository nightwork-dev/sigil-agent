# sigil-agent

> **Embed an agent surface without marrying a runtime.** Your app renders
> sessions, streaming turns, tool approvals, and attention context against one
> set of closed, validated React contracts — and the runtime behind them is an
> adapter you can swap.

## Why

Every agent UI starts the same way: components written directly against one
runtime's wire format. The types leak, the approval button quietly becomes
policy, and a year later the "chat component" cannot render anything but that
one backend. sigil-agent is the extraction of a real product's agent surface
into the boundary that prevents this: a runtime-neutral core whose schemas
fail closed on unknown provider fields, adapters that translate rather than
re-export, and visual components you install as owned source and restyle
freely. The core never imports a runtime; a conformance suite defines what any
runtime adapter must prove.

The repository deliberately separates versioned behavior from copied visual
composition:

- `packages/core` owns runtime-neutral React contracts and providers.
- `packages/eve` translates Eve sessions, messages, and events into core.
- `packages/react-query` routes validated, open-kind agent outcomes through an
  application-owned handler registry with explicit duplicate/unhandled policy
  and invalidation or revision-guarded cache replacement helpers.
- `packages/gonk` binds authenticated Gonk tools and approval outcomes.
- `registry` contains installable HUD, chat, context, and approval UI.

This repository does not ship a simulated reference application. Sigil Chat is
the live integration proof, exercising a real agent runtime through Eve,
authenticated Gonk tools, React Query reconciliation, attention context,
approval, sessions, and forking. See
[`docs/HOST-INTEGRATION.md`](./docs/HOST-INTEGRATION.md) for the host
contract a consuming application must implement.

Core must not import Eve, Gonk, TanStack Router, React Query, or product
persistence. Runtime adapters translate into its public contracts.
Applications serialize validated attention/context into
`AgentSendInput.clientContext`; runtime adapters transport that string without
inventing or normalizing application state.

## Architecture

<p align="center"><img src="assets/architecture.svg" alt="sigil-agent architecture: a host application renders the owned-source registry UI (agent-hud), which composes the versioned, runtime-neutral core package @niwork/agent — closed contracts, Standard Schema validation, and a conformance suite. Core imports no runtime; adapters translate, never re-export. Three adapters, @niwork/agent-eve, @niwork/agent-react-query, and @niwork/agent-gonk, translate into core from above and each bind to one external system below: the Eve runtime, the host's React Query cache, and an authenticated Gonk MCP server." width="880"></p>

## Protocol boundary

[`docs/specs/AGENT-UI-PROTOCOL-DECISION.md`](./docs/specs/AGENT-UI-PROTOCOL-DECISION.md)
compares AI SDK UI with AG-UI and records the current ruling: AI SDK is the
closer comparator for client application state, AG-UI is a transport protocol,
and Sigil Agent should prove adapters before changing its core contracts.

## Packages

| Package | Role |
| --- | --- |
| [`@niwork/agent`](./packages/core) | Runtime-neutral contracts, providers, attention, context draft, outcomes, catalog, and the conformance suite. |
| [`@niwork/agent-eve`](./packages/eve) | Translates Eve sessions/events into core contracts; Eve catalog and semantic-fork helpers. |
| [`@niwork/agent-react-query`](./packages/react-query) | Dispatches validated domain outcomes through application-owned React Query reconciliation handlers. |
| [`@niwork/agent-gonk`](./packages/gonk) | Authenticated, framework-mountable Gonk Web MCP handlers and tool-consent bridging. |
| [`registry`](./registry) | Owned-source HUD/chat/context/approval UI, installed through the Sigil registry rather than imported as a package. |

All four packages are published at `0.1.x` on a configured npm registry (a
local Verdaccio instance at `localhost:4873` during development).

## Quickstart

Embedding the HUD in a host application:

1. Install the runtime-neutral contracts plus the adapters you need:
   ```bash
   pnpm add @niwork/agent @niwork/agent-eve @niwork/agent-react-query @niwork/agent-gonk
   ```
2. Install the owned-source registry component through the Sigil Design
   registry (it depends on `@sigil/floating-dock`, `@sigil/button`,
   `@sigil/select`, and `@sigil/textarea` — see
   [`registry/README.md`](./registry/README.md) and `registry/registry.json`
   for the full install contract):
   ```bash
   pnpm dlx shadcn@latest add agent-hud
   ```
3. Wire the minimum provider tree: a runtime session (from `useEveRuntimeSession`
   or your own adapter) inside `AgentRuntimeSessionProvider`, and — if the
   host supports multiple sessions — `AgentThreadControlsProvider` around it.
   See [`docs/HOST-INTEGRATION.md`](./docs/HOST-INTEGRATION.md) for the
   verified step-by-step order, including attention context, React Query
   reconciliation, and authenticated Gonk tool transport.

## Docs index

- [`docs/HOST-INTEGRATION.md`](./docs/HOST-INTEGRATION.md) — the full host
  contract: what a host must own, in what order to wire it, and how the
  conformance suite validates a new runtime adapter.
- [`docs/specs/AGENT-UI-PROTOCOL-DECISION.md`](./docs/specs/AGENT-UI-PROTOCOL-DECISION.md)
  — AI SDK UI vs. AG-UI ruling.
- [`docs/specs/`](./docs/specs/) — the remaining ratified design decisions:
  `CONTEXT-CONSUMER-PROFILE.md`, `GONK-CONSUMER-SPLIT-MANIFEST.md`,
  `RETRIEVAL-CONSUMER-PROFILE.md`, `SKILLS-CONSUMER-PROFILE.md`.
- [`CLAUDE.md`](./CLAUDE.md) (symlinked as `AGENTS.md`) — repo orientation
  for agents working in this codebase.
