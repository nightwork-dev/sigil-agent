# sigil-agent

Embedded-agent contracts, runtime adapters, and owned-source Sigil UI.

The repository deliberately separates versioned behavior from copied visual
composition:

- `packages/core` owns runtime-neutral React contracts and providers.
- `packages/eve` translates Eve sessions, messages, and events into core.
- `packages/react-query` reconciles agent outcomes with server-state caches.
- `packages/gonk` binds authenticated Gonk tools and approval outcomes.
- `registry` contains installable HUD, chat, context, and approval UI.
- `examples/tanstack` is the reference Eve + Gonk + TanStack host.

Core must not import Eve, Gonk, TanStack Router, React Query, or product
persistence. Runtime adapters translate into its public contracts.
