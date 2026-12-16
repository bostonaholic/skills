---
name: updating-bostonaholic-skills
description: Updates the bostonaholic skills plugin installs and the skill copies in other agents' skill directories to the latest release tag. Use when the user explicitly asks to update the bostonaholic skills. Never infer from an outdated skill or a version mismatch. Not for installing; use INSTALL.md.
disable-model-invocation: true
metadata:
  frequency: weekly
---

# Updating bostonaholic skills

Brings each existing install up to the latest release.
It never installs into a harness that lacks the collection, and never adds a
skill to a copy directory that did not hold it.

`<skill-dir>` is this skill's directory. The script needs `node` and `git`
(check with `command -v node git`); it uses `claude`, `codex`, and `goose`
where installed.

## Rules

- **Never ask.** Invoking the skill is the approval.
- **Stop at blockers.** Exit 4 means a harness needs the user's action first.
- **Never delete a skill without a backup.** A retired copy moves to the
  backup directory; an unrecognized copy is only reported.
- **Refreshed:** the Claude Code, Codex, and Goose plugins, the Cursor and
  manual Goose plugin clones (`git pull --ff-only` on the clone's own branch,
  not the release tag), and any collection-named real copy in
  `~/.gemini/antigravity-cli/skills`, `${XDG_CONFIG_HOME:-~/.config}/goose/skills`,
  `${XDG_CONFIG_HOME:-~/.config}/opencode/skills`, `~/.cursor/skills`, and
  `~/agent-data/workflows`, whatever installed it. Each old copy is backed up.
- **Retired:** a skill archived in the release, or recorded in the `skills` CLI
  global lock as installed from `bostonaholic/skills` but no longer shipped. Its
  copies in those directories move to the backup directory, and the pinned
  `skills` CLI removes its global install, links, and lock entry after backing
  up `~/.agents/skills/<name>`.
- **Not touched:** current skills in `~/.claude/skills` and `~/.agents/skills`,
  and project-level `skills` CLI installs. Point the user at the update command
  in INSTALL.md's "One skill" section.

## Steps

- Run `node "<skill-dir>/scripts/update.mjs" plan` and show its whole output;
  it changes nothing.
  - Exit 4: report each `Blocked` line, say what
    [blockers and failures](references/blockers-and-failures.md) advises, stop.
  - `Nothing to do.`: report the `left:` lines and stop.
- Run `node "<skill-dir>/scripts/update.mjs" apply <plan-id>` with its `Plan id`.
  - Exit 1: it names the failed step and the steps not run; report the stderr
    and what the reference advises, and do not retry blindly.
- Run the plan again and expect `Nothing to do.`. A Claude Code or Codex step
  that still shows a gap means its marketplace serves an older version than
  the release; report that gap.
- Report each step run, each `left:` line, and the backup directory.
- Tell the user which harnesses to restart:
  - Claude Code: a new session, or `/reload-plugins`.
  - Codex: a new thread.
  - Goose: a new session.
  - Antigravity, OpenCode, Cursor (plugin and skills): restart the app.
  - Grok Bot: no restart is documented; confirm under Settings > Plugins > Yours.
