# Hosting Sigil Agent

Sigil Agent supplies versioned contracts and runtime adapters plus owned-source
UI. It deliberately does not ship a simulated reference application.

The verified live consumer is Sigil Chat. Its integration proves local Codex
through Eve, authenticated Gonk MCP tools, React Query reconciliation,
attention context, approval consent, multiple sessions, semantic forks,
streaming, cancellation, and reconnect behavior.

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

## Verification standard

A host is not a reference merely because it renders the HUD. It must exercise
a real model and authenticated tool call end to end. Deterministic package
fixtures remain in their owning packages; they are conformance tests, not demo
applications.
