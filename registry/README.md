# Sigil Agent registry source

These components are owned source for installation through the Sigil Design
registry. This package is the implementation donor; Sigil Design owns the
public `@sigil` registry namespace and hosted JSON endpoints.
They expect the consumer to install:

- `@niwork/agent` for neutral runtime and attention contracts.
- Sigil Design's `floating-dock` registry item for anchoring, open/detached
  state, portal ownership, panel geometry, and responsive controls.

`AgentHud` adds only agent state and content composition. It does not copy the
floating dock's mechanics. `AgentHudConversation` is intentionally a minimal
transcript/composer suitable for a compact HUD; consumers can provide a richer
chat surface as `AgentHud.Panel` children.

`registry.json` is the local source install contract. The public install name
is `@sigil/agent-hud`, served by Sigil Design. The `agent-hud` item declares
`@sigil/floating-dock` as a registry dependency and imports the installed
`@/registry/sigil/ui/floating-dock` path. This package deliberately does not
carry a local FloatingDock declaration shim or a sibling-worktree dependency;
`pnpm smoke:registry` verifies the registry metadata and installed import
surface instead.
