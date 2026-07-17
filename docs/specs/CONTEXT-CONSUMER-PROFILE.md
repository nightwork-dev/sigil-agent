# Context consumer profile

> Owner: Sigil Agent
> Canonical contracts: Gonk Core `docs/context-design.md` and `@gonk/context`

This document defines how a Sigil host presents and submits context. It does
not define a compiler, receipt, authorization, deduplication, budgeting, or
persistence contract.

## Product outcome

A user can select several application resources, inspect what is proposed for
the next turn, add or remove items, choose turn/session retention, preview the
compiled result, and later inspect the immutable context captured with the
submitted turn.

The surface reduces restatement without hiding prompt machinery.

## Consumer-owned state

- Immediate attention: route, workspace, ordered selection, focus, allowlisted
  state, and a bounded semantic activity trail.
- Draft attachments and exclusions for the next turn.
- Session-pinned references owned by the host or Eve session.
- Application-owned saved sets containing references, never rendered prompt
  text or cached authorization-sensitive labels.
- Presentation state for the tray, preview, and historical receipt.

High-frequency attention remains in a local external store. Remote saved sets,
session records, and previews use domain React Query hooks. Attention changes
alone must not trigger network traffic.

## Context tray

The composer shows a compact summary and an inspectable tray containing:

- automatic attention;
- explicit turn attachments;
- session pins;
- Gonk-proposed candidates;
- exclusions and compiler drops; and
- privacy and retention controls.

Each item shows source, inclusion reason, sensitivity, retention, approximate
cost, freshness/availability, and permitted remove, suppress, or pin actions.
The tray manages structured references; it is not a raw prompt editor.

## Privacy and retention

Minimal, Focused, and Expanded are user-visible defaults over application
attention. Individual exclusions remain available. A submitted turn freezes
its selected privacy level and context receipt; later UI changes never rewrite
history.

Retention is explicit:

- turn-only attachments clear after confirmed submission;
- session references remain within the current session; and
- saved sets persist resource keys and references only, then re-resolve display
  and authorization state when loaded.

## Preview and send

Preview is read-only, short-lived, redacted by default, and user-triggered or
debounced. The UI renders Gonk's ready/blocked result and selected, dropped,
denied, truncated, or unavailable candidates without reimplementing those
decisions.

At send time the host freezes attention, attachments, exclusions, and session
pins; adapts them to Gonk candidates; compiles through `@gonk/context`; attaches
the resulting artifact and receipt to the Eve turn; and clears turn-only state
only after success. A failed final compilation must not silently send degraded
context.

## React Query projection

Use domain-owned key factories for saved sets, source search, preview, and
session pins. Mutations update or invalidate those same keys. Preview data is
an estimate, not durable prompt truth.

## Adapter boundary

The host may adapt registered application resources and attention snapshots
into Gonk candidates. It must not:

- select, authorize, deduplicate, order, or budget outside Gonk;
- let excluded content re-enter through another consumer path;
- turn attachments into memory automatically; or
- fetch historical private content without current authorization.

## Acceptance

- Multi-selection remains ordered and inspectable.
- Turn-only and session retention behave distinctly.
- The exact final receipt is captured with the submitted turn.
- Denied and dropped items are visible without disclosing protected content.
- Attention updates do not cause query or network churn.
- Core contracts are imported from Gonk rather than restated here.
