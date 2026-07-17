# @niwork/agent-eve

Translates an [Eve](https://www.npmjs.com/package/eve) session — messages,
tool calls, authorization, streaming status — into `@niwork/agent`'s
runtime-neutral contracts. It owns no product persistence; that stays with
the host application.

## Install

```bash
pnpm add @niwork/agent-eve
```

Published at `0.1.x` to a configured npm registry (a local Verdaccio
instance at `localhost:4873` during development). Requires `@niwork/agent`
and `eve` (`0.24.4`) as siblings.

## API surface

Runtime session (`.`):

- `useEveRuntimeSession(options)` — a hook wrapping `eve/react`'s
  `useEveAgent`, returning an `AgentRuntimeSession`. `options` is
  `UseEveAgentOptions<EveMessageData>` minus `reducer`.
- `createEveRuntimeSession(source)` — the non-hook constructor `
  useEveRuntimeSession` is built on; takes an `EveRuntimeSessionSource`
  (`data`, `error`, `status`, `execute()`, `reset()`, `stop()`) and produces
  an `AgentRuntimeSession` with all capabilities (`approvals`,
  `authorization`, `reset`, `stop`, `streaming`, `toolInput`) enabled.
- `mapEveMessage(message)`, `mapEvePart(part)` — the per-message and
  per-part projection (Eve's `dynamic-tool` → core's `tool-call`, Eve's
  `authorization` → core's `authorization`, etc.). Eve's `step-start` parts
  are dropped; they carry no presentation content.
- `resolveEveTurnResult(finished, cancelled)` — maps an Eve turn's finish
  state (or an explicit cancellation) to `AgentTurnResult`.

Catalog (`./catalog`):

- `createEveCatalogProvider(options)` — returns an `AgentCatalogProvider`
  backed by Eve's `Client.info()`. `options` takes `origin` (HTTP/HTTPS, no
  embedded credentials), and optional `auth`, `headers`, `redirect`, or a
  pre-built `client`.
- `projectEveCatalog(info)` — the pure projection from Eve's
  `AgentInfoResult` to `AgentCapabilityCatalog`; validated against
  `AgentCapabilityCatalogSchema` before it leaves `createEveCatalogProvider`.
- `normalizeEveOrigin(origin)` — validates and normalizes a catalog origin
  URL.

Session/fork helpers (`./session`):

- `buildEveForkSeed(input)` — bounds an Eve event stream (message count,
  per-message and total character caps) into an `EveForkSeed` for a semantic
  fork.
- `formatEveForkSeed(seed)`, `prepareEveForkedMessage(seed, message)` — render
  a fork seed as a markdown transcript packet and prepend it to a new user
  message.
- `createFreshEveSessionState()`, `cloneEveSessionState(session)`,
  `cloneEveEvents(events)` — session-state bookkeeping for starting or
  duplicating an Eve session.

## Example

Grounded in Sigil Chat's `ActiveAgentSession` component (`agent-sessions.tsx`),
which wraps `useEveRuntimeSession` with persistence and fork-context
composition:

```tsx
import { useEveRuntimeSession } from "@niwork/agent-eve"
import type { AgentRuntimeSession } from "@niwork/agent"

function useThreadSession(thread: {
  eve: { events: HandleMessageStreamEvent[]; session: SessionState }
}): AgentRuntimeSession {
  return useEveRuntimeSession({
    initialEvents: thread.eve.events,
    initialSession: thread.eve.session,
    onEvent: (event) => {
      // persist events as they stream in
    },
    onFinish: (snapshot) => {
      // persist the finished session + events
    },
  })
}
```

## Boundary rules

- **This package translates; it does not own product persistence.** Session
  snapshotting, thread storage, and active-thread preference are host
  responsibilities (see Sigil Chat's `agent-threads.ts`,
  `agent-session-persistence.ts`).
- **Every projected `AgentRuntimeSession` advertises all core capabilities**
  because Eve supports approvals, authorization, reset, stop, streaming, and
  tool input natively — an adapter for a runtime with a narrower feature set
  should advertise only what it implements.
- **Catalog projection is display-only** and is validated against
  `AgentCapabilityCatalogSchema` before returning — it never carries
  execution or authorization semantics.

See [`../../docs/HOST-INTEGRATION.md`](../../docs/HOST-INTEGRATION.md) for
the full host contract, including how the conformance suite in
`@niwork/agent/conformance` exercises an adapter like this one.
