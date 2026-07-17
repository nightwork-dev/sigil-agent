# @niwork/agent-gonk

Creates authenticated, framework-mountable [Gonk](https://www.npmjs.com/package/@gonk/tool-registry)
Web MCP handlers for an agent runtime, and a bridge from an application's
tool-consent policy to Gonk's `ApprovalProvider`. It owns no listener or
server lifecycle, and it never conflates application authorization with
per-tool-call consent.

## Install

```bash
pnpm add @niwork/agent-gonk
```

Published at `0.1.x` to a configured npm registry (a local Verdaccio
instance at `localhost:4873` during development). Depends on `@gonk/auth`,
`@gonk/tool-registry`, and `@gonk/tool-registry-mcp` (all pinned to
`0.3.1`).

## API surface

- `createAgentWebMcpHandler(options)` — builds a `WebMcpHandler` (Web
  Request/Response). `options` is `WebMcpHandlerOptions` minus
  `allowInsecure`, `allowUnrestrictedTools`, and `makeAuthContext`, plus a
  required `authorize: AgentMcpAuthorizationPolicy`. Throws if neither
  `apiKey` nor `authenticate` is supplied — insecure mounted routes are not
  supported.
- `createAgentMcpAuthContext({ authorize })` — builds the
  `makeAuthContext` Gonk's MCP adapter needs from an
  `AgentMcpAuthorizationPolicy`; reads the authenticated principal off
  `authInfo.extra[GONK_AUTH_INFO_PRINCIPAL]` and throws if it's missing.
  `createAgentWebMcpHandler` calls this internally — reach for it directly
  only if you're composing a `WebMcpHandler` yourself.
- `createAgentMcpBearerHeaders(bearer, headers?)` — binds a bearer token as
  an `Authorization` header for an agent runtime's outgoing connection to
  the same MCP route; throws on an existing `Authorization` header (no
  silent overwrite) or a malformed bearer.
- `createAgentApprovalProvider({ decide, requestId? })` — builds Gonk's
  `ApprovalProvider` from an `AgentToolConsentPolicy`
  (`(request) => "allow" | "ask" | "deny"`). `"ask"` becomes an
  `approval-requested` outcome the HUD can surface; `requestId` defaults to
  `crypto.randomUUID()`.
- `AgentMcpAuthorizationPolicy` — `(input: { principal, request }) =>
  AuthorizationDecision`. Application-level authorization: can this
  authenticated principal call this tool at all.
- `AgentToolConsentPolicy` — `(request: AgentToolConsentRequest) =>
  "allow" | "ask" | "deny"`. Per-call consent: should *this* invocation
  proceed without interrupting the user.
- `AgentToolConsentRequest` — `{ principalId, toolName, tier, inputDigest?,
  target? }`, what a consent policy sees.

## Example

Grounded in Sigil Chat's `mcp-handler.ts` and `auth.ts`, which mount one
handler with a permissive application-authorization policy (all
authenticated principals may call application tools) and leave per-call
risk to the registry's approval provider:

```ts
import { createAgentWebMcpHandler, type AgentMcpAuthorizationPolicy } from "@niwork/agent-gonk"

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

## Boundary rules

- **Authorization and consent are two different questions, answered by two
  different policies.** `AgentMcpAuthorizationPolicy` (`authorize`) decides
  whether a principal may call a tool at all; `AgentToolConsentPolicy`
  (`createAgentApprovalProvider`) decides whether a specific invocation
  needs the user's explicit approval. Don't fold one into the other.
- **No insecure mounted routes.** `createAgentWebMcpHandler` requires
  `apiKey` or `authenticate`; there is no escape hatch.
- **This package owns no listener.** `createAgentWebMcpHandler` returns a
  `WebMcpHandler` the host mounts into its own Request/Response server —
  it does not start one.

See [`../../docs/HOST-INTEGRATION.md`](../../docs/HOST-INTEGRATION.md) for
how authenticated tool transport fits into the overall host contract.
