# CI fix

Read this only under the `CI fix` grant, after the cycle's CI report. Resolve
the links below from this skill's directory.

## Preconditions

Target a failing check only when all of these hold; otherwise report which
failed and keep watching:

- the check has a readable log, read this cycle
- the [CI rerun](references/ci-rerun.md) step did not re-run it this cycle
- the logical check has fewer than 2 attempts
- this is not the cycle-3 poll, because no later poll can read the result
- the PR is not approved, because a push after approval can dismiss it
- feedback handling did not end the turn with items waiting on the user,
  because a push moves the head under them

## Call

Call the Skill tool with `fixing-failing-ci`, passing the PR URL, the poll's
`head`, and the display name of each targeted check. Without a Skill tool,
follow the [skill call rules](shared/skill-calls.md). It binds the checkout,
attributes, fixes, commits, and pushes once. When it is not installed, report
that, treat the CI grant as `CI rerun` for the rest of the arming, and keep
watching.

Act on each check's outcome line:

- `fixed <sha>`: one attempt for that check. Report `CI fix <n>/2 for <check>`
  with the details the skill reported.
- `not attributable`: report it; no attempt is counted.
- `binding failure head-moved`: skip the fix this cycle. Any other
  `binding failure`: report the condition; no attempt is counted.
- `exclusion`: stop as `CI exclusion` and present the candidate diff.
- `push failure`: stop as `Push failure` with the actual error output.

## Bound

Per cycle: 1 call, so 1 preflight run and 1 fix commit. Per arming: 3 fix
commits and 2 attempts per logical check. A commit targeting several checks
counts against each, and attempt counts carry over when someone else pushes a
new head. Keep these counts in the transcript: none passes 3, and every stop
report names them. A check that fails after its second attempt, on any head,
stops as `CI fix bound`, naming the check, head SHA, and both fix SHAs. Never
extend the bound.
