# Fix and push

Read this before editing a file for an attributed check.

## Fence

- Edit only files in the editable set, with the smallest change that fixes
  the attributed failure.
- Run the failing check locally, with the command its workflow runs, until it
  passes. When it cannot run locally (it needs a secret or a service the
  machine lacks), say so in the report instead of claiming it passes.

## Exclusions

The check is `exclusion` when the candidate fix would:

- edit a test file, or CI or check configuration: anything under `.github/`,
  or config for CI, linting, formatting, type checking, test running, or
  coverage. When unsure, treat it as configuration.
- edit a file outside the editable set
- add a skip, disable, or suppression marker (`eslint-disable`, `@ts-ignore`,
  `# noqa`, `.skip(`)
- add exec- or eval-like code, network calls, or credential handling

A fix that cannot be applied, or that leaves the check failing locally, is
also `exclusion`. Keep the candidate diff for the report, then restore only
the paths the attempt changed.

## Commit

- Stage the edited paths with `git add --pathspec-from-file=<file>`, never
  `git add -A`.
- Commit with `git commit -F <file>`. The subject is
  `fix: repair failing CI check`; the body holds only `head <sha>` and one
  `job <job-id>` line per fixed check. Check names and log lines never enter
  the commit message: GitHub reads closing keywords, `@` mentions, and
  trailers from pushed commit text, and the PR's own workflows set check
  names.

## Publish

Push with the command the user or the repository's agent instructions name
for PR branches (for example `gh stack push`), else plain `git push`, which
the binding covers. Any other command must have its remote and destination
branch named by its arguments, its configuration, or those instructions;
otherwise report `binding failure publish-target-unknown` and push nothing.
Never add a force flag. A rejected push is `push failure`, reported with the
actual error output.
