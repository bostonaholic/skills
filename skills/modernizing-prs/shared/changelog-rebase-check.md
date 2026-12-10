<!-- Canonical file: shared/changelog-rebase-check.md at the repository root. Edit it there, then run npm run sync-shared. -->

# Changelog rebase check

A rebase onto a base that cut a release can apply cleanly and still move the
branch's `[Unreleased]` bullets under the new release heading, or duplicate a
release section. Nothing fails until the next release.
`scripts/changelog-rebase-check.mjs` catches it with git reads only. Run it
after every rebase, conflicted or clean, before pushing:

```sh
node <skill-dir>/shared/scripts/changelog-rebase-check.mjs <base-ref>
```

`<skill-dir>` is the directory of the skill that linked this file, and
`<base-ref>` is the ref the branch was rebased onto. It reads `CHANGELOG.md`
at the repository root on `HEAD` and on `<base-ref>`, and each release
section on the base must be identical on `HEAD`, ignoring link reference
definitions and blank lines around the section. A release section the
base lacks passes only above every base release, where a prepared release
sits.

- **Exit 0:** continue. `changelog: false` means one side has no
  `CHANGELOG.md`.
- **Exit 1:** each problem names its section. For `changed-release`, move
  every `added` line back under `[Unreleased]` in its `###` group, restore
  every `removed` line, commit, and re-run until it exits 0. Delete a
  `duplicate-section` copy and restore a `missing-release` section from the
  base. When the PR's own diff before the rebase edits that released section
  on purpose, keep the edit and report it instead.
- **Exit 2 or 3:** stop and report stderr.
