# Basic Eve example

This is the smallest Sigil Agent host shape: one Eve-backed runtime session,
the neutral provider, and a HUD component that your app installs from Sigil
Design as owned source.

```bash
pnpm --filter @sigil-agent-example/basic-eve typecheck
```

In a real app, install the HUD first:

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

Then adapt `src/AgentHost.tsx` to the agent name and Eve route mounted by
your application.
