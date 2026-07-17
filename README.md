<p align="center"><img src="assets/wordmark.svg" alt="sigil agent" width="660"></p>

> **Embed an agent surface without marrying a runtime.** Your app renders
> sessions, streaming turns, tool approvals, and attention context against one
> set of closed, validated React contracts — and the runtime behind them is an
> adapter you can swap.

<p align="center"><img src="assets/agent-hud.png" alt="The agent-hud registry component embedded in Sigil Chat: a floating dock panel showing a live agent session with a user message, a connection_search tool call and a gonk__sigil-chat-status tool call both marked output available, and the assistant's rendered JSON response." width="880"></p>

This is the agent surface those packages render: sessions, streaming,
tool-call approvals, and attention context, in a host application that owns
all the policy. Nothing above is a demo widget — it's the same `agent-hud`
registry component, `@niwork/agent` contracts, and `@niwork/agent-eve`
adapter described below, running against a real Eve session in Sigil Chat.

## Why

Every agent UI starts the same way: a chat component written directly
against one runtime's wire format. It works, so nobody thinks about the
coupling — until a second runtime, a second tool-approval policy, or a
second host application needs the same surface, and the component turns out
to only be able to render *that one backend*. The types leak, the approval
button quietly becomes policy, and rewriting from scratch is cheaper than
untangling it.

sigil-agent is the extraction of a real product's agent surface into the
boundary that prevents this: a runtime-neutral core whose schemas fail
closed on unknown provider fields, adapters that translate rather than
re-export, and visual components you install as owned source and restyle
freely. The core never imports a runtime; a conformance suite defines what
any runtime adapter must prove before you can trust it.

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
| [`registry`](./registry) | Owned-source HUD/chat/context/approval UI, donated to the Sigil Design registry rather than imported as a package. |

All four packages (`@niwork/agent`, `@niwork/agent-eve`,
`@niwork/agent-react-query`, `@niwork/agent-gonk`) are published at `0.1.x`
on the public npm registry — `pnpm add` works with no extra registry
configuration. `registry` is not published as a package; its components are
installed as owned source through the Sigil Design registry (see below).

## Minimal integration

This is the smallest real host: one Eve-backed session, wired through the
runtime-neutral provider, rendered by the installed `agent-hud` component.
It compiles as written against the published `@niwork/agent` and
`@niwork/agent-eve` packages — no persistence, thread switching, or attention
context, which are real host responsibilities described in
[`docs/getting-started.md`](./docs/getting-started.md) and
[`docs/HOST-INTEGRATION.md`](./docs/HOST-INTEGRATION.md).

```tsx
import {
  AgentRuntimeSessionProvider,
  useAgentRuntimeSession,
} from "@niwork/agent"
import { useEveRuntimeSession } from "@niwork/agent-eve"
import { AgentHud } from "@/components/ui/agent-hud" // installed via the registry

function AgentHost() {
  const session = useEveRuntimeSession({
    agent: "support", // matches a `withEve({ agents: { support } })` mount
    onEvent: (event) => {
      // project tool outcomes into your app state — see
      // docs/HOST-INTEGRATION.md step 5 for the React Query version.
    },
    onFinish: (snapshot) => {
      // persist the finished turn if your host owns session history.
    },
  })

  return (
    <AgentRuntimeSessionProvider session={session}>
      <AgentHud.Root>
        <AgentHud.Trigger />
        <AgentHud.Panel placeholder="Ask about this workspace…" />
      </AgentHud.Root>
    </AgentRuntimeSessionProvider>
  )
}
```

`useEveRuntimeSession` and the `AgentHud` composition above are exactly the
pattern `docs/HOST-INTEGRATION.md` builds on with persistence, fork context,
and attention/context serialization — read it before wiring a real host.

## Which package do I need?

| Goal | Install |
| --- | --- |
| Render the HUD against Eve | `@niwork/agent` + `@niwork/agent-eve`, plus the `@sigil/agent-hud` registry item |
| Target a different runtime | `@niwork/agent` only — write your own `AgentRuntimeSession` adapter and run it through `packages/core`'s conformance suite before treating it as done |
| Update app state from tool results | `@niwork/agent-react-query`, registering a handler per outcome `kind` |
| Authenticated Gonk tools | `@niwork/agent-gonk`, mounted with an `AgentMcpAuthorizationPolicy` |

## Quickstart

1. Install the runtime-neutral contracts plus the adapters you need:
   ```bash
   pnpm add @niwork/agent @niwork/agent-eve @niwork/agent-react-query @niwork/agent-gonk
   ```
2. Configure the Sigil Design registry namespace in `components.json`, then
   install the owned-source HUD component (it depends on
   `@sigil/floating-dock`, `@sigil/button`, `@sigil/select`, and
   `@sigil/textarea`):
   ```json
   {
     "registries": {
       "@sigil": "https://ui.nightwork.dev/r/{name}.json"
     }
   }
   ```
   ```bash
   pnpm dlx shadcn@latest add @sigil/agent-hud
   ```
3. Wire the provider tree shown in [Minimal integration](#minimal-integration)
   above, then extend it: `AgentThreadControlsProvider` if the host supports
   multiple sessions, attention/context serialization, React Query outcome
   reconciliation, and authenticated Gonk tool transport. See
   [`docs/getting-started.md`](./docs/getting-started.md) for the full walk
   and [`docs/HOST-INTEGRATION.md`](./docs/HOST-INTEGRATION.md) for the
   verified step-by-step order.

## Docs index

- [`docs/getting-started.md`](./docs/getting-started.md) — install, provider
  wiring, the host responsibilities checklist, and how to confirm it's
  working.
- [`docs/HOST-INTEGRATION.md`](./docs/HOST-INTEGRATION.md) — the full host
  contract: what a host must own, in what order to wire it, and how the
  conformance suite validates a new runtime adapter.
- [`docs/specs/AGENT-UI-PROTOCOL-DECISION.md`](./docs/specs/AGENT-UI-PROTOCOL-DECISION.md)
  — AI SDK UI vs. AG-UI ruling.
- [`docs/specs/`](./docs/specs/) — the remaining ratified design decisions:
  `CONTEXT-CONSUMER-PROFILE.md`, `RETRIEVAL-CONSUMER-PROFILE.md`,
  `SKILLS-CONSUMER-PROFILE.md`. The executed Gonk/Sigil Agent consumer-spec
  split manifest that produced them is retained locally as program history,
  not part of this tracked tree.
- [`CLAUDE.md`](./CLAUDE.md) (symlinked as `AGENTS.md`) — repo orientation
  for agents working in this codebase.
