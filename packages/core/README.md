# @niwork/agent

Runtime-neutral React contracts, providers, and presentation-facing helpers
for embedding an agent in a host application. It defines what an agent
session, message, tool call, approval, attention context, and thread looks
like to the UI layer — nothing here talks to a specific agent runtime.

## Install

```bash
pnpm add @niwork/agent
```

This package is published at `0.1.x` to a configured npm registry (a local
Verdaccio instance at `localhost:4873` during development); point `pnpm` at
it the same way you would for any other `@sigil/*` package in this
ecosystem.

## API surface

Contracts and session (`.` / `./contracts` / `./session`):

- `AgentRuntimeSession` — the shape a runtime adapter must implement:
  `status`, `data`, `capabilities`, `send()`, and optional `reset()`,
  `stop()`, `respondToToolInput()`.
- `AgentMessage`, `AgentMessagePart` (`text`, `reasoning`, `file`,
  `tool-call`, `authorization`) — the typed message model presentation code
  renders.
- `AgentSendInput` — `{ message, headers?, clientContext? }`, the shape a
  host passes to `session.send()`.
- `AgentTurnResult` — `succeeded | failed | cancelled` outcome of a turn.
- `AgentRuntimeSessionProvider` / `useAgentRuntimeSession()` — context
  plumbing for the active session.
- `hasPendingApproval(session)`, `isAgentSessionBusy(session)` — presentation
  predicates over a session.
- Standard Schema validators (`AgentMessageSchema`, `AgentSendInputSchema`,
  `AgentRuntimeSessionSchema`, `AgentTurnResultSchema`, etc.) for adapters and
  tests to assert contract conformance.

Thread controls (`./thread-controls`):

- `AgentThreadControls` — `activeThreadId`, `threads`, `createThread()`,
  `forkActiveThread(intent?)`, `selectThread(id)`.
- `AgentThreadControlsProvider` / `useAgentThreadControls()` — optional
  context; hosts that don't support multiple threads simply don't provide it.
- `AgentForkIntent` — `{ sourceThreadId, sourceRevision? }`, passed to
  `forkActiveThread`.

Attention (`./attention`, `./attention-telemetry`, `./context-privacy`,
`./context-draft`):

- `AttentionContext` — what the host is currently looking at:
  `application`, `route`, `workspace?`, `selection?`, `selections?`,
  `hover?`, `history?`.
- `AttentionProvider` / `useAttention()` — context plumbing.
- `serializeAttention(context, privacyLevel)` — bounded (4 KB), privacy-aware
  JSON serialization used to build `AgentSendInput.clientContext`.
- `formatAttentionLabel(attention)` — a short human label for HUD triggers.
- `useAttentionTelemetry(options)` — a reducer-backed hook for hosts that
  need to track selection/hover/activity history themselves.
- `AttentionPrivacyLevel` (`"minimal" | "focused" | "expanded"`),
  `useAttentionPrivacyLevel()`, `setAttentionPrivacyLevel()` — a
  `localStorage`-backed user preference.
- `serializeAttentionDraft(context, privacy, excludedKeys?, attachments?)`,
  `useTurnContextAttachments()`, `useAttentionExclusions()`,
  `addTurnContextAttachment()`, `addContextAttachment()`,
  `removeTurnContextAttachment()`, `setAttentionItemExcluded()`,
  `clearContextDraft()`, `setContextDraftScope(id)` — the per-turn context
  draft: user-visible, user-editable attachments and exclusions layered on
  top of the ambient `AttentionContext` before serialization.

Outcomes (`./outcomes`):

- `AgentDomainOutcome` — `{ id, kind, resource, operation?, changedIds?,
  deduplicate? }`, the presentation-facing shape a tool result projects into
  when it names a domain-level effect (see `@niwork/agent-react-query` for the
  dispatcher that consumes these).
- `AgentDomainOutcomeSchema`, `createDeduplicatingOutcomeDispatcher()`.

Catalog (`./catalog`):

- `AgentCapabilityCatalog`, `AgentCatalogEntry`, `AgentCatalogProvider` — a
  neutral projection of what skills/subagents a runtime exposes, for hosts
  that want to render a capability browser. `@niwork/agent-eve` supplies the
  Eve-backed provider.

Conformance (`./conformance`):

- `runAgentRuntimeConformance(fixture)` — runs the success/failure/
  cancellation and (optional) reconnect/tool-input scenarios against a test
  fixture's `AgentRuntimeSession` and asserts every result validates against
  the core schemas. See "Conformance suite" in
  [`../../docs/HOST-INTEGRATION.md`](../../docs/HOST-INTEGRATION.md) for how
  an adapter author wires this against a new runtime.

## Example

Providing a session and reading it back, grounded in
[`packages/eve/src/index.ts`](../eve/src/index.ts) (`createEveRuntimeSession`)
and Sigil Chat's `AppAgentSessions` component (`agent-sessions.tsx`):

```tsx
import {
  AgentRuntimeSessionProvider,
  hasPendingApproval,
  isAgentSessionBusy,
  useAgentRuntimeSession,
  type AgentRuntimeSession,
} from "@niwork/agent"

function AgentHost({
  session,
  children,
}: {
  session: AgentRuntimeSession
  children: React.ReactNode
}) {
  return (
    <AgentRuntimeSessionProvider session={session}>
      {children}
    </AgentRuntimeSessionProvider>
  )
}

function AgentTriggerLabel() {
  const session = useAgentRuntimeSession()
  if (hasPendingApproval(session)) return <span>Approval needed</span>
  if (isAgentSessionBusy(session)) return <span>Working…</span>
  return <span>Ask the agent</span>
}
```

## Boundary rules

- **Core imports no Eve, Gonk, TanStack Router, React Query, or product
  persistence.** Every runtime-, transport-, or storage-specific concern
  lives in an adapter package or the host application.
- **`AgentSendInput.clientContext` is an opaque, application-serialized
  string.** Core provides `serializeAttention`/`serializeAttentionDraft` to
  build it; adapters transport that string without inventing or normalizing
  application state.
- **Client metadata is display-only.** `AgentCapabilityCatalog`,
  `AttentionContext`, and outcome payloads describe what's true for
  rendering; they never carry authorization or consent policy.
- **Reconciliation is not mutation.** `AgentDomainOutcome` names an effect a
  tool already performed server-side; consuming it (in
  `@niwork/agent-react-query`) invalidates or replaces cached reads, it never
  performs the write.

See [`../../docs/HOST-INTEGRATION.md`](../../docs/HOST-INTEGRATION.md) for
the full host contract and [`../../docs/specs/`](../../docs/specs/) for the
ratified design decisions behind these contracts.
