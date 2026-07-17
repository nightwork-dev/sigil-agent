# Gonk / Sigil Agent consumer-spec split manifest

> Status: executed 2026-07-17
> Governing task: Sigil Chat `EXECUTION-TASKS.md` T21

The three former mixed Sigil Chat specifications were replaced with
provenance notes after the Gonk-owned canonical documents shipped. This
manifest records the completed authority seam.

## Gonk-owned canonical material

Gonk owns protocol, persistence, retrieval, authorization, and security
semantics. These documents are the sole authority:

- `gonk-core/docs/context-design.md`;
- `gonk-core/docs/skills-design.md`;
- `gonk-core/docs/retrieval-design.md`; and
- `gonk/docs.local/specs/SIGIL-GONK-CONTRACT-DISPOSITION-20260716.md` for the
  cross-repository disposition and shipped package anchors.

They own:

- context contributor, compiler, budget, clearance, and receipt contracts;
- managed skill records, scope resolution, lifecycle, activation, provenance,
  and authorization contracts; and
- retrieval source modes, indexing generations, query/ranking, authoritative
  resolution, citations, freshness, receipts, storage SPIs, and authorization
  gates.

No version of those contracts is copied into this repository. The former mixed
documents remain available in Sigil Chat git history at
`4cce235ce8716a691510f3469831c8c9817a4e4b`; their live paths are provenance
notes only.

## Sigil Agent consumer material

Sigil Agent owns only the consumer profiles:

- [`CONTEXT-CONSUMER-PROFILE.md`](./CONTEXT-CONSUMER-PROFILE.md);
- [`SKILLS-CONSUMER-PROFILE.md`](./SKILLS-CONSUMER-PROFILE.md); and
- [`RETRIEVAL-CONSUMER-PROFILE.md`](./RETRIEVAL-CONSUMER-PROFILE.md).

Those profiles cover:

- context-tray and composer interaction, exact-preview UX, per-turn capture,
  React Query projection, and runtime-adapter guidance;
- skill catalog/library/detail presentation, capability-gated actions, React
  Query projection, and Eve/host-discovered read-only catalog guidance; and
- retrieval search/result/citation presentation, context attachment behavior,
  React Query projection, source-specific rendering, and adapter guidance.

These consumer documents must link to Gonk's canonical contracts rather than
restating their TypeScript interfaces or lifecycle rules.

## Completed execution

The Gonk canonical documents and Core 0.3.1 packages landed first. Sigil Agent
then extracted only consumer guidance, and Sigil Chat replaced the mixed specs
with links and provenance notes. There is now one authoritative contract home
per concern.
