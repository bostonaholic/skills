<!-- Canonical file: shared/ci-fix-preflight.md at the repository root. Edit it there, then run npm run sync-shared. -->

# Push binding preflight

A matching `HEAD` alone does not tie the checkout to the PR: a branch stacked
on the PR head has the same SHA, and a push goes where the push settings
point. Before pushing to a PR's branch, run
[`scripts/ci-fix-preflight.mjs`](scripts/ci-fix-preflight.mjs) from the PR's
checkout, where `<skill-dir>` is the directory of the skill that linked this
file and `<head>` is the PR head SHA last read:

```bash
node <skill-dir>/shared/scripts/ci-fix-preflight.mjs <pr-url> <head>
```

- **`binding: ok`:** a plain `git push` reaches the PR's head branch, and
  `editable` lists every file the PR changed and kept, sorted.
- **`binding: fail`:** `condition` names the first check that failed, such as
  `head-moved` or `dirty-worktree`; the script header lists them all. Push
  nothing.
- **Exit 1:** a read failed or the file list may be truncated. Report the
  stderr and push nothing.
- **Exit 2 or 127:** a malformed argument, or `git` or `gh` is missing. Report
  the stderr and push nothing.
