# Blockers and failures

Read this when `update.mjs` exits 1 or 4, or prints a `Blocked` or `left:` line.

## Contents

- Exit codes
- Blockers
- Release could not be read
- Failed steps
- Left lines
- Backups

## Exit codes

| Code | Meaning                                         | Next                                                  |
| ---- | ----------------------------------------------- | ----------------------------------------------------- |
| 0    | Plan printed, or every step ran                 | Verify with a second plan                             |
| 1    | A step failed, or the release could not be read | Report the tool's stderr; fix the cause, then re-plan |
| 2    | Usage: bad arguments or a malformed plan id     | Pass `plan`, or `apply` with the 40-hex `Plan id`     |
| 3    | The plan changed since it was printed           | Run the plan again                                    |
| 4    | The plan is blocked                             | Resolve each `Blocked` line, then re-plan             |

## Blockers

Nothing runs while any blocker stands, in any harness.

- **`claude CLI is not on PATH`**, **`codex CLI is not on PATH`**, or
  **`goose CLI is not on PATH`**: the install exists but its CLI cannot run.
  Put the CLI on PATH, or update that harness by hand and re-plan.
- **`cannot read 'claude plugin list --json'`** or the Codex equivalent: the CLI
  printed its own error, quoted in the line, and the harness's own files
  (`installed_plugins.json`, `config.toml`) show the collection installed.
  Codex lists nothing while any marketplace root lacks a manifest; remove the
  dead marketplace with `codex plugin marketplace remove <name>`, then re-plan.
  Without such files the harness is skipped with a `left:` line instead.
- **`cursor-plugin` or `goose-plugin` foreign origin, non-git install, not a
  clone, or diverged**, or a clone that is behind the release and dirty,
  detached, or without an upstream branch: the install at
  `~/.cursor/plugins/local/bostonaholic` or `~/.agents/plugins/bostonaholic`
  cannot update cleanly. Commit or discard local changes, check out its branch,
  set its upstream, or reinstall per INSTALL.md. A clone already at or past the
  release tag is never checked for these. The pull follows the clone's own
  branch, so it can land past the release tag.
- **`skills-cli` ... `npx is not on PATH`**: the `skills` CLI lock lists a
  retired skill, and its removal needs `npx`. Put Node's `npx` on PATH, or run
  the `skills remove -g` command by hand and re-plan.

## Release could not be read

The script runs the release's own `update.mjs` when it differs from the
installed copy, so the release's manifest is read by the updater that ships
with it. Updaters older than this behavior parse the manifest themselves and
fail on a layout they do not know, such as
`lists a skill path this script cannot read: ./skills/<name>` from a 0.127.0 or
older install reading the flat layout. Run the latest release's updater once
from a temporary clone; it updates the installs, including this skill:

```sh
source=https://github.com/bostonaholic/skills.git
tag=$(git ls-remote --tags --refs --sort=-v:refname "$source" 'v*' | head -1 | sed 's|.*refs/tags/||')
clone=$(mktemp -d)
git clone --quiet --depth 1 --branch "$tag" "$source" "$clone"
node "$clone/skills/updating-bostonaholic-skills/scripts/update.mjs" plan
node "$clone/skills/updating-bostonaholic-skills/scripts/update.mjs" apply <plan-id>
rm -rf "$clone"
```

## Failed steps

A failed step stops the run and prints the tool's stderr, the failed step, and
each step not run. Earlier steps stay applied; fix the cause and re-plan.

## Left lines

`left:` lines are reports, not errors. The script never changes these:

- A symlink or file where a collection skill goes, such as a `skills` CLI
  install linked into `~/.cursor/skills`. Update it as INSTALL.md's "One skill" section shows.
  A real directory under a collection name is refreshed, whatever installed it.
- A directory with no `SKILL.md` under a collection name.
- A retired skill name that is a symlink or file, or a directory with no
  `SKILL.md`. Delete it by hand if unwanted.
- A Claude Code or Codex listing that failed where no install is shown.
- `bostonaholic@skills` installed in Claude Code at project or local scope.
  Update it with the `claude plugin update` command the line shows.

## Backups

Each replaced or retired copy moves to
`${XDG_DATA_HOME:-~/.local/share}/updating-bostonaholic-skills/backups/<UTC timestamp>/<harness>/<name>`,
and each `~/.agents/skills` copy the `skills` CLI removes is copied to
`<UTC timestamp>/skills-cli/<name>` first. To undo one, move it back over the
new copy; a restored `skills-cli` copy also needs `skills add` to return to the
lock. The script never prunes backups.
