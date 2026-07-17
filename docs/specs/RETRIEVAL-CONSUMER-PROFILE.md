# Retrieval consumer profile

> Owner: Sigil Agent
> Canonical contracts: Gonk Core `docs/retrieval-design.md` and
> `@gonk/retrieval`

This document defines search, result, citation, attachment, and source-specific
presentation in a Sigil host. Gonk owns source discovery, indexing contracts,
queries, authorization coordination, citations, receipts, and context
contribution.

## Product outcome

A user can search authorized application or connected sources, filter results,
understand match reasons, inspect authoritative surrounding content, attach one
or several results, see freshness and provenance, and inspect stable citations
and compiler disposition.

## Consumer surface

Application adapters understand domain resources such as document passages,
annotations, decisions, graph nodes, reducer schemas, execution traces, files,
and project records. They provide source-specific labels, previews, navigation,
and authoritative resolution without defining a second agent-facing retrieval
contract.

Search and context use remain distinct:

```text
search -> inspect/select -> Gonk context candidate -> compile -> Eve turn
```

Automatic retrieval, when enabled by product policy, is visible in preview
with its reason, sources, selected/dropped hits, approximate cost, and citation
handles. Excluding a hit affects the turn; it does not delete the source or
write memory.

## React Query projection

Use domain key factories for sources, searches, resources, source health, and
index jobs. Search is a query. Index requests are mutations with status
queries. Source or revision changes invalidate related projections. Cached
snippets are display data, never authorization proof.

Attention changes alone do not fetch. Automatic search is send/preview
triggered or debounced.

## Eve and subagents

Eve owns execution, streaming, sessions, and final turn metadata, not the
retrieval index. A root agent may request authorized retrieval through Gonk.
A subagent receives only material explicitly delegated to it unless the host
independently grants a Gonk connection and principal.

Turn metadata captures the final context receipt, citation handles, retrieval
activation identifiers, and source/index versions needed for explanation.

## Source-specific rendering

Every result retains source identity, resource identity, revision, freshness,
and match explanation. The UI must distinguish unavailable, stale, revoked,
and denied states without leaking protected labels, snippets, or counts.
Citation navigation resolves the authoritative revision through the current
authorization path.

## Deferred consumer work

Semantic/vector ranking, cross-source diversity, and unified slow-source recall
remain optional future enhancements. The Sigil consumer must work against the
shipped lexical and native-index baseline without an embedding vendor.

## Acceptance

- Users can inspect, attach, exclude, and cite authorized results.
- Search, context selection, and model injection remain separate.
- Hidden sources do not leak through presentation or errors.
- React Query owns remote projections, not retrieval authority.
- Eve captures final citations and receipts without owning the index.
- Core query, citation, receipt, and authorization contracts are imported from
  Gonk rather than restated here.
