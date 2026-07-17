# Skills consumer profile

> Owner: Sigil Agent
> Canonical contracts: Gonk Core `docs/skills-design.md` and `@gonk/skills`

This document defines the Sigil skill library, review workflow, React Query
projection, and host adapters. Gonk owns managed records, lifecycle, scope,
activation, receipts, authorization, and discovery semantics.

## Product outcome

A user can search available skills, understand origin and scope, inspect
instructions and requirements, attach or activate a skill, author or revise a
managed skill, review agent proposals, inspect provenance, and archive or
restore records when authorized.

## Catalog presentation

The UI may combine Gonk-managed skills with read-only host or package catalogs,
but it must preserve origin, scope, capabilities, and mutability. Host adapters
do not become a second managed registry.

The library supports filters for status, origin, scope, freshness, pinning,
recent use, requirements, and writability. Details include overview,
instructions, supporting files, activation, provenance, history/diff, bounded
test results, and permitted management actions. State cannot rely on color
alone.

Scope and shadowing are explicit: show the active definition, shadowed
definitions, winning tier, and whether an edit creates or changes an override.

## Actions and review

The UI uses Gonk's read, attach, and activate vocabulary. A skill is
instructions, not an executable handler; any supporting executable uses normal
tool authorization and consent.

Authoring uses a structured form plus markdown editing. Agent-authored skills
enter staging and remain absent from ordinary discovery until reviewed. The
review surface exposes reason, source trace, requested scope, requirements,
provenance, validation, and a diff. Promotion is an explicit human-authorized
transition.

Editing preserves revisions and conflicts. Small patches show a diff; complete
rewrites show before/after; supporting-file changes are reviewed individually.
Archive is preferred to hard deletion. Pinning protects against automatic
archival but does not grant activation or execution authority.

## Context visibility

The context tray distinguishes installed, attached, activated, unavailable,
denied, and budget-dropped skill states. Readiness, attachment, activation
reason, and compiler disposition are separate dimensions.

## React Query projection

Use domain key factories for catalog, detail, staged records, archives,
freshness, and bounded tests. Successful mutations reconcile or invalidate the
same keys. Optimistic updates are limited to reversible metadata; body and
supporting-file edits use authoritative responses.

## Agent access

An embedded agent may search, inspect, attach, request activation, draft a
staged skill, propose a patch, or request a bounded test when authorized. It
may not silently promote its own proposal, widen scope, edit protected records,
enable write/exec requirements, or hard-delete content.

## Deferred consumer work

Evidence-backed curation and comparative skill evaluation remain later work.
They must not be presented as shipped managed-skill semantics.

## Acceptance

- Managed and host-installed origins remain distinguishable.
- Scope and shadowing are visible before mutation.
- Agent proposals remain structurally staged until approved.
- Activation and compiler disposition appear in the context surface.
- React Query projects remote state without owning registry truth.
- Core lifecycle and authorization contracts are imported from Gonk rather
  than restated here.
