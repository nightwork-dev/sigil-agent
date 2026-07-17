# Gonk / Sigil Agent consumer-spec split manifest

> Status: prepared, not executed
> Governing task: Sigil Chat `EXECUTION-TASKS.md` T21

The three mixed Sigil Chat specifications cannot be copied wholesale into
either repository. This manifest records the authoritative seam so the split
can be executed once the Gonk-owned canonical documents exist.

## Gonk-owned canonical material

Gonk owns protocol, persistence, retrieval, authorization, and security
semantics. The future Gonk documents must be the sole authority for:

- context contributor, compiler, budget, clearance, receipt, saved-set, and
  persistence contracts;
- managed skill records, scope resolution, lifecycle, activation, provenance,
  testing, and authorization contracts; and
- retrieval source modes, indexing generations, query/ranking, authoritative
  resolution, citations, freshness, receipts, storage SPIs, and authorization
  gates.

No version of those contracts is copied into this repository. Until Gonk lands
their canonical homes, the existing mixed documents in Sigil Chat remain the
historical source and T21 remains open.

## Sigil Agent consumer material

Sigil Agent owns only the consumer profile:

- context-tray and composer interaction, exact-preview UX, per-turn capture,
  React Query projection, and runtime-adapter guidance;
- skill catalog/library/detail presentation, capability-gated actions, React
  Query projection, and Eve/host-discovered read-only catalog guidance; and
- retrieval search/result/citation presentation, context attachment behavior,
  React Query projection, source-specific rendering, and adapter guidance.

These consumer documents must link to Gonk's canonical contracts rather than
restating their TypeScript interfaces or lifecycle rules.

## Execution rule

The split is atomic across the two repositories: land the Gonk canonical
documents, extract only the consumer sections here, then replace the mixed
Sigil Chat documents with links and provenance notes. Do not leave two
authoritative copies during a staged migration.
