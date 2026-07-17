# Hosting Sigil Agent

Sigil Agent supplies versioned contracts and runtime adapters plus owned-source
UI. It deliberately does not ship a simulated reference application.

The verified live consumer is Sigil Chat. Its integration proves local Codex
through Eve, authenticated Gonk MCP tools, React Query reconciliation,
attention context, approval consent, multiple sessions, semantic forks,
streaming, cancellation, and reconnect behavior. Every code fragment below is
drawn from that integration (`sigil-chat/apps/web/src/` and
`sigil-chat/apps/gonk/src/`).

## Package responsibilities

- `@sigil/agent` owns runtime-neutral contracts, providers, attention, context,
  thread controls, and presentation-facing outcomes.
- `@sigil/agent-eve` translates Eve session state and stream events into those
  contracts. It does not own product persistence.
- `@sigil/agent-react-query` validates and dispatches outcomes through
  application-owned reconciliation handlers. It does not expose raw cache
  authority.
- `@sigil/agent-gonk` creates authenticated, framework-mountable Web MCP
  handlers. It owns no listener and does not conflate application
  authorization with tool consent.
- The registry supplies owned-source HUD and agent presentation composed from
  Sigil Design primitives.

## Host responsibilities

A real host must provide:

1. an actual runtime and model configuration;
2. authenticated tool transport and application authorization;
3. consent policy outside presentation components;
4. durable session storage, active-session preference, and fork provenance;
5. attention/context collection with explicit privacy controls;
6. application-owned React Query keys and reconciliation handlers;
7. installed registry source and navigation render targets; and
8. runtime verification covering streaming, tool calls, approval, failure,
   cancellation, reconnect, session switching, and forks.

Core UI must not import Eve, Gonk, TanStack Router, or product persistence.
Adapters translate; applications compose and persist.

## Wiring order

The pieces below have a genuine dependency order — later steps read state the
earlier ones establish. This is the order Sigil Chat wires them in.

### 1. Authenticated tool transport (Gonk)

Mount one `@sigil/agent-gonk` Web MCP handler per server, with an
`AgentMcpAuthorizationPolicy` deciding whether an authenticated principal may
call application tools at all (`sigil-chat/apps/gonk/src/mcp-handler.ts`,
`auth.ts`):

```ts
import { createAgentWebMcpHandler, type AgentMcpAuthorizationPolicy } from "@sigil/agent-gonk"

const authorizeSigilMcpRequest: AgentMcpAuthorizationPolicy = () => ({
  outcome: "allow",
  reason: "Authenticated Sigil MCP principals may access application tools",
})

export function createSigilMcpHandler({ apiKey, port }: { apiKey: string; port: number }) {
  return createAgentWebMcpHandler({
    source: createSigilRegistry(),
    serverName: "sigil-chat-gonk",
    serverVersion: "0.0.1",
    allowedHosts: [`127.0.0.1:${port}`, `localhost:${port}`],
    apiKey,
    authorize: authorizeSigilMcpRequest,
    enableDnsRebindingProtection: true,
    enableJsonResponse: true,
    writeToolPolicy: "permissive",
  })
}
```

Per-call consent (should *this* invocation interrupt the user) is a separate
policy, bridged with `createAgentApprovalProvider` into Gonk's registry-level
`ApprovalProvider`. Keep it distinct from `authorize` above — one answers "can
this principal use this tool," the other answers "does this specific call
need explicit approval."

### 2. Runtime session (Eve adapter, or your own)

Build an `AgentRuntimeSession` per active thread. Sigil Chat layers
persistence, fork-context composition, and a same-turn re-entrancy guard
around `useEveRuntimeSession` (`sigil-chat/apps/web/src/components/agent-sessions.tsx:274-310`):

```tsx
const eveSession = useEveRuntimeSession({
  ...persistenceCallbacks,
  initialEvents: agentEventsForReplay(thread.eve.events),
  initialSession: thread.eve.session,
  onEvent: handleEvent,
})

const session = useMemo<AgentRuntimeSession>(
  () => ({
    ...eveSession,
    send: async (input) => {
      const result = await eveSession.send({
        ...input,
        clientContext: composeClientContext(input.clientContext, thread.forkSeed),
      })
      if (result.status === "succeeded") await handleSendSuccess(input)
      return result
    },
  }),
  [eveSession, handleSendSuccess, thread.forkSeed],
)
```

If you're targeting a different runtime, build your own
`AgentRuntimeSession` (or wrap `createEveRuntimeSession`'s pattern) and run it
through the conformance suite (see below) before treating it as done.

### 3. Session and thread persistence

Own durable session storage, active-thread preference, and fork provenance
outside `@sigil/agent`. Sigil Chat's `agent-threads.ts` /
`agent-threads.server.ts` back `AgentThreadControls` with real queries and
mutations, and `agent-session-persistence.ts` coordinates single-writer
snapshot persistence against `useEveRuntimeSession`'s `onEvent`/`onFinish`
callbacks. Provide `AgentThreadControlsProvider` above the session provider
so HUD thread-switcher UI can read it:

```tsx
<AgentThreadControlsProvider value={controls}>
  <AgentRuntimeSessionProvider session={session}>
    <AgentOutcomeProjector session={session} />
    {children}
  </AgentRuntimeSessionProvider>
</AgentThreadControlsProvider>
```

### 4. Attention and context collection

Provide an `AttentionContext` (`application`, `route`, `selection(s)`,
`history`) reflecting what the host is currently looking at, and let the
per-turn context draft (`@sigil/agent/context-draft`) layer user-added
attachments and exclusions on top of it. Serialize both into
`AgentSendInput.clientContext` before sending, respecting the user's stored
privacy level (`sigil-chat/apps/web/src/hooks/use-app-agent-session.ts`):

```tsx
const send = useCallback<AgentRuntimeSession["send"]>(async (input) => {
  const attachments = getTurnContextAttachments()
  const result = await session.send({
    ...input,
    ...(attention || attachments.length > 0
      ? {
          clientContext: serializeAttentionDraft(
            attention,
            getAttentionPrivacyLevel(),
            getAttentionExclusions(),
            attachments,
          ),
        }
      : {}),
  })
  if (result.status === "succeeded") {
    clearAttentionExclusions()
    clearTurnContextAttachments()
  }
  return result
}, [attention, session])
```

`serializeAttention`/`serializeAttentionDraft` enforce a 4 KB byte budget and
degrade gracefully (dropping hover history, then history, then optional
selection fields, then truncating required fields) rather than throwing —
but the host still owns the privacy level the user has chosen and must not
silently widen it.

### 5. React Query outcome handlers

Register one `AgentOutcomeReconciliationHandler` per domain outcome `kind`
your tools can produce, and dispatch outcomes as they arrive from tool output
(`sigil-chat/apps/web/src/lib/agent-domain-outcomes.tsx`):

```tsx
export function createAgentDomainOutcomeDispatcher(queryClient: QueryClient) {
  return createReactQueryOutcomeDispatcher({
    queryClient,
    handlers: [reviewDocumentChangedHandler],
    duplicateKindPolicy: "reject",
    unhandledOutcomePolicy: "ignore",
  })
}
```

Sigil Chat extracts outcomes from tool `output` fields via a small client
command projector (`AgentOutcomeProjector`,
`sigil-chat/apps/web/src/components/agent/agent-outcome-projector.tsx`) that
watches `session.data.messages` for newly-`output-available` tool calls and
dispatches whatever domain outcome (or DOM command) they carry — that
transport shape is application-specific, not part of `@sigil/agent`'s
contract.

### 6. Registry UI and navigation render target

Install `agent-hud` (and any other registry items you need) through the
Sigil Design registry, then compose it with the session/attention providers
already in place:

```bash
pnpm dlx shadcn@latest add agent-hud
```

```tsx
<AgentHud.Root>
  <AgentHud.Trigger />
  <AgentHud.Panel navigationTarget={<Link to="/agent">Open full chat</Link>} />
</AgentHud.Root>
```

`AgentHud.Panel`'s `navigationTarget` is where a host wires its own
full-screen chat route; the registry component's built-in
`AgentHudConversation` is intentionally a minimal transcript/composer, not a
replacement for a dedicated chat surface.

### 7. Runtime verification

Before calling a host integration done, exercise a real model and
authenticated tool call end to end: streaming, at least one tool call, an
approval round-trip, a failure, a cancellation, a reconnect, switching active
sessions, and a semantic fork. Deterministic package fixtures (like the
conformance suite below) prove contract shape; they are not a substitute for
this.

## Conformance suite

`@sigil/agent/conformance` exports `runAgentRuntimeConformance(fixture)`,
which exercises an `AgentRuntimeSession` end to end and asserts every result
validates against the core schemas. An adapter author for a new runtime
should write a fixture and run this suite before shipping the adapter.

A fixture implements `AgentRuntimeConformanceFixture`:

```ts
interface AgentRuntimeConformanceFixture {
  createSession(
    scenario: "success" | "failure" | "cancellation",
  ): AgentRuntimeSession | Promise<AgentRuntimeSession>
  readonly projection?: {
    createSession(): AgentRuntimeSession | Promise<AgentRuntimeSession>
    reconnect(): AgentRuntimeSession | Promise<AgentRuntimeSession>
  }
}
```

`runAgentRuntimeConformance`:

1. Calls `createSession("success" | "failure" | "cancellation")` for each
   scenario, validates the returned session against
   `AgentRuntimeSessionSchema`, checks that every capability flag
   (`reset`/`stop`/`toolInput`) is implemented if and only if it's
   advertised, sends a turn, and asserts the turn result matches the
   scenario (`succeeded`/`failed`/`cancelled`).
2. If `projection` is supplied, calls `projection.createSession()` and
   `projection.reconnect()`, and asserts both project the exact same
   `AgentSessionData` — proving message/tool-call/authorization state
   survives a reconnect unchanged. The reconnected session must report
   `status: "idle"`.
3. If the projection session advertises `toolInput`, calls
   `respondToToolInput([{ requestId: "request-approval", optionId: "allow" }])`
   and validates the resulting `AgentTurnResult` shape.

`@sigil/agent-eve`'s own test suite is the reference invocation
(`packages/eve/src/index.test.ts`): it builds Eve-shaped fixture data, wraps
`createEveRuntimeSession` around it for each scenario, and reconnects from a
`structuredClone` of the same data to prove the Eve adapter's projection is
lossless:

```ts
const report = await runAgentRuntimeConformance({
  createSession: (scenario) =>
    createEveRuntimeSession(source({ messages: [] }, async () =>
      scenario === "failure"
        ? { finished: { status: "error", error: new Error("...") }, cancelled: false }
        : scenario === "cancellation"
          ? { finished: null, cancelled: true }
          : { finished: { status: "ready", error: undefined }, cancelled: false },
    )),
  projection: {
    createSession: () => createEveRuntimeSession(source(eveConformanceData, execute)),
    reconnect: () => createEveRuntimeSession(source(structuredClone(eveConformanceData))),
  },
})
```

A new runtime adapter follows the same shape: three `createSession` branches
for the turn scenarios, and — if the runtime supports resuming a persisted
session — a `projection` pair proving the resumed session's data matches the
original.

## Verification standard

A host is not a reference merely because it renders the HUD. It must exercise
a real model and authenticated tool call end to end. Deterministic package
fixtures remain in their owning packages; they are conformance tests, not demo
applications.
