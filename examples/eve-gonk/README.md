# Eve + Gonk example

This fixture shows the boundary between an Eve runtime connection and an
embedded authenticated Gonk MCP route. It does not start a listener; the
handler is mounted by your app server.

```bash
pnpm --filter @sigil-agent-example/eve-gonk typecheck
```

The important shape is in `src/mcp.ts`:

- `createAgentWebMcpHandler` returns a framework-mountable Web handler.
- `authorize` answers application authorization.
- `createAgentApprovalProvider` bridges per-call user consent.
- `createAgentMcpBearerHeaders` gives the Eve connection the bearer for the
  same route without hiding any existing headers.
