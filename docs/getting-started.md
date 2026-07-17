# Getting started

This is the full install-to-verified walk for embedding the agent surface in
a host application. Read [`HOST-INTEGRATION.md`](./HOST-INTEGRATION.md)
alongside this for the depth behind each step — this document is the
condensed checklist and the copy-pasteable commands.

## 1. Install

All four packages are published at `0.1.x` on the public npm registry
(`registry.npmjs.org`), so a plain install works with no extra configuration:

```bash
pnpm add @niwork/agent @niwork/agent-eve
# add the adapters your host needs:
pnpm add @niwork/agent-react-query   # React Query outcome reconciliation
pnpm add @niwork/agent-gonk          # authenticated Gonk MCP tools
```

If you're developing against an unpublished `0.1.x` prerelease or a fork,
point pnpm at a local Verdaccio instance instead (`localhost:4873` in this
repo's own development setup) — that's a fallback for pre-publish work, not
the default path.

## 2. Install the registry component

`agent-hud` is owned source, not a package — you install it into your app
and can restyle or extend it freely. It's distributed through the Sigil
Design registry and depends on four Sigil primitives. First configure the
registry namespace in `components.json`:

```json
{
  "registries": {
    "@sigil": "https://ui.nightwork.dev/r/{name}.json"
  }
}
```

Then install the component:

```bash
pnpm dlx shadcn@latest add @sigil/agent-hud
```

This pulls in `@sigil/floating-dock`, `@sigil/button`, `@sigil/select`, and
`@sigil/textarea` as registry dependencies. The source copy in this repository
is the implementation donor; Sigil Design owns the public `@sigil` registry
distribution.

## 3. Wire the provider tree

The minimum tree is one runtime session inside `AgentRuntimeSessionProvider`:

```tsx
import {
  AgentRuntimeSessionProvider,
  useAgentRuntimeSession,
} from "@niwork/agent"
import { useEveRuntimeSession } from "@niwork/agent-eve"
import { AgentHud } from "@/components/ui/agent-hud"

function AgentHost() {
  const session = useEveRuntimeSession({
    agent: "support", // matches a `withEve({ agents: { support } })` mount
    onEvent: (event) => {
      // project tool outcomes into your app state
    },
    onFinish: (snapshot) => {
      // persist the finished turn if your host owns session history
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

If your host supports more than one concurrent session, wrap this in
`AgentThreadControlsProvider` so the HUD's thread-switcher UI has something
to read from — see `HOST-INTEGRATION.md` step 3.

If you're targeting a runtime other than Eve, build your own
`AgentRuntimeSession` (the same shape `useEveRuntimeSession` returns) and run
it through `packages/core`'s conformance suite before treating the adapter as
done.

## 4. Host responsibilities checklist

`@niwork/agent` deliberately does not own any of the following — a real host
must provide them. This is condensed from `HOST-INTEGRATION.md`; follow the
link on any row for the worked example from Sigil Chat's own integration.

| # | Responsibility | Owned by |
| --- | --- | --- |
| 1 | An actual runtime and model configuration | Your runtime adapter (Eve, or your own) |
| 2 | Authenticated tool transport and application authorization | `@niwork/agent-gonk` + your `AgentMcpAuthorizationPolicy` |
| 3 | Consent policy for individual tool calls, outside presentation components | Your app, bridged via `createAgentApprovalProvider` |
| 4 | Durable session storage, active-session preference, fork provenance | Your app's persistence layer |
| 5 | Attention/context collection with explicit privacy controls | Your app, serialized into `AgentSendInput.clientContext` |
| 6 | React Query keys and reconciliation handlers | `@niwork/agent-react-query`, one handler per outcome `kind` |
| 7 | Installed registry source and navigation render targets | The `agent-hud` component you installed in step 2 |
| 8 | Runtime verification: streaming, tool calls, approval, failure, cancellation, reconnect, session switching, forks | Your test suite |

Full detail and real code for each row: [`HOST-INTEGRATION.md`](./HOST-INTEGRATION.md#host-responsibilities).

## 5. Prove it works

With the minimal tree from step 3 wired up and a real (or locally mounted)
Eve agent behind it, you should see:

- The `AgentHud.Trigger` renders and reflects session status (`idle`,
  `submitted`, `streaming`, `error`) as `data-agent-state`.
- Opening the panel and sending a message shows your turn, then streams the
  assistant's reply into the panel as it arrives.
- If your Eve agent has tools mounted, tool calls render as
  `output-available`/`input-available` buttons in the transcript as they
  resolve — the same shape shown in the README screenshot.
- `session.status` moves `idle → submitted → streaming → idle` (or `error`)
  over the course of a turn; `session.data.messages` accumulates the turn's
  messages.

If none of that happens, check in order: the `agent` option matches a real
`withEve({ agents })` mount, the registry component actually installed
(`@/components/ui/agent-hud` resolves), and the provider tree matches step 3
exactly — `useAgentRuntimeSession` throws a clear error if `AgentHud` is
rendered outside `AgentRuntimeSessionProvider`.

## Next

- [`HOST-INTEGRATION.md`](./HOST-INTEGRATION.md) — the full wiring order,
  including attention context, React Query reconciliation, and authenticated
  Gonk tool transport, with real code from Sigil Chat's integration.
- [`specs/`](./specs/) — ratified design decisions if you're extending the
  core contracts rather than just consuming them.
