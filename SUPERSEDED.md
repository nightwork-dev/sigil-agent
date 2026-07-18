# sigil-agent — SUPERSEDED (2026-07-17)

This repository has been **dissolved**. Its contents were split along the React
line and re-homed into the `@zigil` npm scope; `sigil-agent` no longer ships as a
standalone package set.

## Where everything went

| Old (`@niwork`) | New (`@zigil`) |
| --- | --- |
| `@niwork/agent` (contract spine) | `@zigil/agent-surface` — React-free contract, per-file subpaths (`/catalog`, `/conformance`, `/contracts`, `/outcomes`) |
| `@niwork/agent` (React tier: session/attention/thread-controls/context-*) | `@zigil/agent-react` — subpaths (`/attention`, `/attention-telemetry`, `/context-draft`, `/context-privacy`, `/session`, `/thread-controls`) |
| `@niwork/agent-react-query` | `@zigil/agent-react-query` |
| `@niwork/agent-eve` | `@zigil/agent-eve` |
| `@niwork/agent-gonk` | `@zigil/agent-gonk` (Sigil-side adapter; depends down on `@gonk/auth`, `@gonk/tool-registry`, `@gonk/tool-registry-mcp`) |
| `agent-hud` registry component | sigil-design registry (`packages/ui`) |

All five `@zigil/*` packages are published to public npm at `0.1.0`. The contract
packages live in **sigil-design** (`/Users/dr/Dev/templates/sigil-design/packages/`);
sigil-design owns the agent interaction contract.

## Why

The agent interaction contract is deformed by UI pressure (the `ReactNode` leak),
so it is **Sigil-tier**, not a standalone or Gonk-tier concern. `sigil-agent` had
one consumer (sigil-chat), one adapter (Eve), no self-demo, and a one-item
registry in exile — it never earned a standalone boundary.

## Authority

- Decision record: `Dev/docs/ecosystem-decisions.md` §8
- Ratified plan: `Dev/platform/ecosystem/specs/neutral-contract-consolidation-final-plan-20260717.md`

This repository is preserved as history (full git log + the retired
`examples/tanstack` reference). Do not delete it; do not resume publishing from
it.
