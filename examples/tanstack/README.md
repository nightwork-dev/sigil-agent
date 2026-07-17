# TanStack reference host

This is a minimal reference-composition host for `@sigil/agent`. Its portless
name is `sigil-agent-example`, so it cannot collide with Sigil Design or Sigil
Chat.

The host is intentionally small, but it is real: TanStack Start renders a React
application with a shared Query client, a fake agent runtime, and the
registry-owned `AgentHud`.
The fake runtime demonstrates the product seams a host is expected to own:

- session create, select, and fork through `AgentThreadControls`;
- active attention context through `AttentionProvider`;
- approval presentation, including allow-once, deny, and always-allow;
- in-flight cancellation plus a reconnect recovery action; and
- domain outcome reconciliation through `@sigil/agent-react-query`.

The app imports `AgentHud` from the registry source and supplies the installed
`@/registry/sigil/ui/floating-dock` path locally, matching the registry import
contract without copying the HUD into this example.

## Commands

Run `pnpm install` at the repository root after pulling this example so the new
workspace package gets its local `vite`, `vitest`, React, and TanStack Query
links and generates the file-based route tree.

```bash
pnpm --filter @sigil/agent-example-tanstack dev
pnpm --filter @sigil/agent-example-tanstack test
pnpm --filter @sigil/agent-example-tanstack typecheck
pnpm --filter @sigil/agent-example-tanstack build
```

The root route owns only the HTML document and `QueryClientProvider`; the index
route is thin wiring around the independently mountable reference workspace.
Live Eve and Gonk services remain opt-in adapter concerns—the deterministic fake
runtime keeps the default test and build free of external credentials.
