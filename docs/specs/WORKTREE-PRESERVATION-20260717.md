# Sigil Chat extraction preservation record

Captured before commit decomposition on 2026-07-17. This record identifies
the exact authored working states that the graduation pass must preserve. It
does not make either dirty worktree canonical.

## Sigil Chat donor worktree

- path: the Sigil Chat donor worktree (a `codex/sigil-chat` checkout of the Sigil Design repository; since retired)
- branch: `codex/sigil-chat`
- base commit: `ff89086696340fe302537d426826379664d2b5fe`
- status entries: 108 (55 tracked, 53 untracked)
- staged diff: empty
- tracked binary diff SHA-256:
  `0631293f981c480e142800941ff5f2a5bb6a81378b28b286cd2725ff163245c4`
- sorted untracked tar stream SHA-256:
  `e9ab730410158c78ed3fe185c11d06d301d3cea104cc0ede7bd95da96d4d8823`

## Sigil Agent extraction worktree

- path: this repository's working tree
- branch: `codex/sigil-agent-extraction`
- base commit: `0cf72f488271cf0ec8039ec18ef9f664e6c276da`
- status entries before this record: 38 (17 tracked, 21 untracked)
- staged diff: empty
- tracked binary diff SHA-256:
  `99df6974143e1e81865420c01e49675624a8127172cb688ed33eeedaf92b9292`
- sorted untracked tar stream SHA-256:
  `01dd8063dd26cfa19455d610066ea6834b51fdc94ccee417d681a3b83a4214ac`

## Reproduction commands

```sh
git rev-parse HEAD
git status --short
git diff --binary | shasum -a 256
git diff --cached --binary | shasum -a 256
git ls-files --others --exclude-standard -z \
  | LC_ALL=C sort -z \
  | tar --null -T - -cf - \
  | shasum -a 256
```

The untracked digest includes paths and contents through the deterministic tar
stream. Generated `.omx` state is not part of a release commit candidate.
