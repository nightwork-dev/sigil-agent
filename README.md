# sigil-agent

Embedded-agent contracts, runtime adapters, and owned-source Sigil UI.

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
the live integration proof for local Codex through Eve, authenticated Gonk
tools, React Query reconciliation, attention context, approval, sessions, and
forking. See [`docs/HOST-INTEGRATION.md`](./docs/HOST-INTEGRATION.md) for the
host contract a consuming application must implement.

Core must not import Eve, Gonk, TanStack Router, React Query, or product
persistence. Runtime adapters translate into its public contracts.
Applications serialize validated attention/context into
`AgentSendInput.clientContext`; runtime adapters transport that string without
inventing or normalizing application state.

## Protocol boundary

[`docs/specs/AGENT-UI-PROTOCOL-DECISION.md`](./docs/specs/AGENT-UI-PROTOCOL-DECISION.md)
compares AI SDK UI with AG-UI and records the current ruling: AI SDK is the
closer comparator for client application state, AG-UI is a transport protocol,
and Sigil Agent should prove adapters before changing its core contracts.
