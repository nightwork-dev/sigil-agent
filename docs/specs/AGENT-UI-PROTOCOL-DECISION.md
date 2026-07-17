# Agent UI protocol decision: AI SDK UI and AG-UI

> Status: decision brief; compatibility work not yet implemented
> Updated: 2026-07-16
> Scope: `@niwork/agent` public contracts and future runtime adapters

## Plain-English ruling

AI SDK UI and AG-UI are not two interchangeable versions of the same thing.

- **AI SDK UI is an application toolkit.** It gives a React application a
  message model, typed message parts, chat state, transports, tool result and
  approval helpers, and provider-facing generation machinery.
- **AG-UI is a wire protocol.** It standardizes how a remote agent and frontend
  exchange run lifecycle events, streamed text and tool calls, message and
  state snapshots, deltas, activities, and errors.
- **Sigil Agent is a presentation system and adapter seam.** It should own how
  attention, tool activity, approvals, authorization, context, threads, and
  review are rendered and composed. It should not quietly become a third
  general-purpose agent transport protocol.

The immediate comparison for the current `AgentMessage` and
`AgentMessagePart` contracts is **AI SDK `UIMessage`**, because both represent
client application state. AG-UI becomes important at the boundary between a
remote agent runtime and that client state.

The recommendation is therefore layered:

```text
remote agent runtime
        |
        | AG-UI, Eve events, or another runtime protocol
        v
runtime adapter and event reducer
        |
        | AI SDK UIMessage-compatible application projection
        v
Sigil Agent presentation contracts and UI
```

Do not add either dependency to `@niwork/agent` until the compatibility fixtures
below have been written. An adapter may depend on one of them; the visual core
should not inherit a transport runtime by accident.

## What each layer owns

| Concern | AI SDK UI | AG-UI | Sigil Agent |
| --- | --- | --- | --- |
| Typed UI message history | Primary application model (`UIMessage`) | Portable message snapshots | Renders a projection; should not invent incompatible basics |
| React chat state | `useChat` and transport integration | Not its primary job | Provider/context and owned UI composition |
| Model/provider calls | Yes, through AI SDK Core/providers | No; agent implementation is external | No |
| Network protocol | Customizable chat transport, commonly AI SDK streams | Primary purpose; vendor-neutral event protocol | Adapter seam only |
| Run/step lifecycle | Expressed through stream/application behavior | Explicit run and step events | Visualizes lifecycle and attention |
| State synchronization | Application-managed message state | Snapshot plus JSON Patch delta events | Reconciles the state it is given |
| Tool calls/results | Typed message parts and tool helpers | Tool-call streaming events and tool messages | Tool HUD and result presentation |
| Tool approval | First-class approval request/response flow | Can represent the interaction, but app policy remains external | Consent UI and callbacks; never persistence policy |
| Custom frontend activity | Typed data parts | Activity messages/events | Rich owned-source components |
| Agent/runtime neutrality | Provider-neutral inside the AI SDK ecosystem | Protocol- and vendor-neutral | Runtime adapters are the neutrality boundary |

## Where the current core overlaps

The current core defines text, reasoning, file, tool-call, authorization, and
message types in `packages/core/src/contracts.ts`. The overlap is real:

- `AgentMessage` and its `parts` mirror the purpose of `UIMessage`;
- `AgentToolCallState` overlaps AI SDK tool-part and approval states;
- `AgentSessionStatus`, `send`, and `stop` overlap responsibilities exposed by
  `useChat`; and
- streamed reasoning, tool activity, and session lifecycle can also be derived
  from AG-UI events.

The Sigil-specific value is not those discriminated unions by themselves. It
is the presentation and policy boundary layered over them: attention grouping,
HUD composition, approval callbacks, authorization display, thread controls,
context inspection, review, and reconciliation.

## Important non-equivalences

1. **Authorization is not tool approval.** Sigil's
   `AgentAuthorizationPart` represents an external authorization ceremony such
   as OAuth. AI SDK tool approval answers whether one tool execution may
   proceed. They can share presentation without sharing policy.
2. **AG-UI messages are not the whole AG-UI protocol.** Its value is the event
   lifecycle, snapshots, deltas, activities, and reconnection semantics. Merely
   mapping its message objects would miss the reason to adopt it.
3. **AI SDK `UIMessage` is application state, not necessarily durable truth.**
   Durable threads, runs, jobs, approvals, and audit records remain owned by
   their server-side systems.
4. **Sigil attention state is presentation state.** It should be derived from
   runtime events and durable records rather than promoted into a universal
   wire protocol.

## Recommended package shape

Existing packages remain:

- `@niwork/agent` — presentation contracts, React provider, attention and
  approval callbacks;
- `@niwork/agent-eve` — Eve-to-core projection;
- `@niwork/agent-react-query` — server-state reconciliation; and
- `@niwork/agent-gonk` — authenticated Gonk tools and durable outcome bindings.

Potential packages are gated, not approved automatically:

- `@niwork/agent-ai-sdk` — add only after a real AI SDK consumer proves the
  mapping. It should accept or project `UIMessage` and use AI SDK transport
  helpers without making `@niwork/agent` depend on AI SDK.
- `@niwork/agent-ag-ui` — add only when a real AG-UI runtime is consumed. It
  should reduce ordered AG-UI events into the same presentation projection and
  preserve run/thread identifiers and raw-event provenance.

Do not create a generic `@niwork/agent-protocol` package. The protocol already
belongs to the runtime or to AG-UI; another neutral envelope would recreate the
problem this review is trying to remove.

## Compatibility proof before contract changes

Create shared fixtures for:

1. streamed assistant text;
2. visible reasoning summaries;
3. file attachments;
4. tool input streaming, completion, failure, and denial;
5. one-time and standing approval presentation;
6. external authorization required/completed/declined;
7. stop/cancel and transport failure;
8. reconnect from a message snapshot;
9. run/step progress and custom frontend activity; and
10. thread/run provenance needed for fork and reconciliation.

For each fixture, prove:

- Eve -> Sigil projection remains lossless for UI behavior;
- AI SDK `UIMessage` -> Sigil projection either maps losslessly or records the
  intentional extension;
- AG-UI events -> Sigil projection is deterministic and handles snapshots,
  deltas, duplicated events, and interrupted streams; and
- no presentation callback directly changes durable approval or authorization
  policy.

Only then choose among these outcomes:

1. **Direct structural adoption:** core uses AI SDK-compatible message shapes
   without depending on its React hooks.
2. **Adapter adoption:** core stays deliberately smaller, with named and tested
   AI SDK and AG-UI mappings.
3. **Documented divergence:** retain a local field only where it expresses a
   Sigil-specific presentation requirement neither upstream model carries.

The expected outcome is **adapter adoption**, with vocabulary aligned to AI SDK
where equivalent and AG-UI treated as an optional transport boundary.

## Cross-project index

The studio-wide review and links to the Deadletters, Gonk, and Mirk decisions
live in
[`platform/ecosystem/specs/community-primitive-boundary-review.md`](../../../../platform/ecosystem/specs/community-primitive-boundary-review.md).

## References

- AI SDK `UIMessage`: <https://ai-sdk.dev/docs/reference/ai-sdk-core/ui-message>
- AI SDK transports: <https://ai-sdk.dev/docs/ai-sdk-ui/transport>
- AI SDK `useChat`: <https://ai-sdk.dev/docs/reference/ai-sdk-ui/use-chat>
- AI SDK tool approvals: <https://ai-sdk.dev/docs/ai-sdk-core/tools-and-tool-calling>
- AG-UI messages: <https://docs.ag-ui.com/concepts/messages>
- AG-UI events: <https://docs.ag-ui.com/concepts/events>
- AG-UI repository: <https://github.com/ag-ui-protocol/ag-ui>
