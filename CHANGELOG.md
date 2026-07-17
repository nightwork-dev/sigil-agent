# Changelog

## 0.1.x — 2026-07-17

Initial public release of the package family, extracted from the Sigil Chat
product and proven there as the live integration host.

- `@niwork/agent@0.1.0` — runtime-neutral contracts, providers, attention and
  context-draft state, domain outcomes, catalog projection, and the adapter
  conformance suite. Closed unions with Standard Schema validation at every
  public boundary; unknown provider fields fail closed.
- `@niwork/agent-eve@0.1.0` — Eve runtime adapter: session/event translation,
  cursor and continuation ownership, bounded semantic-fork derivation,
  origin-configured catalog projection. Passes the shared conformance suite
  through the real adapter.
- `@niwork/agent-react-query@0.1.0` — validated, open-kind outcome dispatch
  through application-owned handlers with explicit duplicate/unhandled
  policies and constrained cache operations (invalidate, replace,
  revision-guarded replace). Failed reconciliation never consumes its
  dedupe key.
- `@niwork/agent-gonk@0.1.2` — authenticated, framework-mountable Gonk Web MCP
  handler with principal propagation, disclosure filtering, and tool-consent
  bridging kept separate from application authorization.
- `registry/agent-hud` — owned-source HUD installed via the Sigil Design
  registry; navigation behind a render prop, approval as application
  callbacks.
