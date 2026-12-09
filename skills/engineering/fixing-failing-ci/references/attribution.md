# Attribution

Read this for each targeted check whose log was read.

Quote one log line that names a file, test, or symbol in the editable set.
That line is the attribution. Otherwise the check is `not attributable` and
nothing changes: flaky tests, runner and network faults, and missing secrets
end here.

When the same check also fails on the base branch, report that too. Before
offering or starting a fix for the base, search the repository's open and
recently merged PRs for one, by the failing check, test, or advisory ID. Link
any match instead of writing a second fix.
