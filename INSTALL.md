# Installing

The Claude Code and Cursor plugins install every skill as one bundle that you update in one step. `npx skills` copies the skills you pick into your project or home directory, for Claude Code, Codex, Cursor, and other agents; you own and edit the copies. Grok Bot gets its own copy script below. Pick one per agent: installing two ways on one agent gives it every skill twice.

To update every install on a machine at once, run the `updating-bostonaholic-skills` skill. It plans first and changes only installs that exist: the Claude Code and Codex plugins, the Cursor plugin clone (a fast-forward pull of the clone's own branch), and each skill already present in the Antigravity (`~/.gemini/antigravity-cli/skills`), OpenCode, Cursor (`~/.cursor/skills`), and Grok Bot (`~/agent-data/workflows`) skill directories, whatever installed it. It backs up every copy it replaces. It also retires skills the collection no longer ships: it moves their copies in those directories to the backup, and removes those the `skills` CLI installed globally from `bostonaholic/skills`. It does not update current skills in `~/.claude/skills`, `~/.agents/skills`, or project-level `npx skills` installs; use `npx skills@latest update` for those.

## Claude Code

In a Claude Code 2.1.275 or later session, install in one step:

```text
/plugin install bostonaholic --marketplace bostonaholic/skills
```

From a terminal, or in an older Claude Code, add the marketplace, then install the plugin:

```sh
claude plugin marketplace add bostonaholic/skills
claude plugin install bostonaholic@skills
```

Update the marketplace first, then the plugin:

```sh
claude plugin marketplace update skills
claude plugin update bostonaholic@skills
```

## Cursor

Cursor loads plugin skills from `skills/<name>/SKILL.md`. This repository's `.cursor-plugin/plugin.json` lists the published skills, and `.cursor-plugin/marketplace.json` lets you import the repo from GitHub. See [Agent skills](https://cursor.com/docs/context/skills).

Install the plugin:

```sh
git clone https://github.com/bostonaholic/skills ~/.cursor/plugins/local/bostonaholic
```

Then run `Developer: Reload Window`. To update:

```sh
git -C ~/.cursor/plugins/local/bostonaholic pull
```

Teams can instead import this repository as a team marketplace from the Cursor dashboard, or from Customize with From GitHub Repository. That import reads `.cursor-plugin/marketplace.json`.

To copy the published skills into your user skill directory instead of installing the plugin:

```sh
npx skills@latest add bostonaholic/skills --skill '*' --agent cursor --global --yes
```

That writes each skill to `~/.cursor/skills/<name>/`. A project install without `--global` writes `.agents/skills/<name>/`. Cursor also reads `~/.agents/skills/` and `.cursor/skills/`.

## Codex

Codex reads project skills from `.agents/skills/<name>/SKILL.md` and user skills from `~/.agents/skills/<name>/SKILL.md`. See [Build skills](https://developers.openai.com/codex/skills). The skills CLI installs there with `--agent codex`:

```sh
npx skills@latest add bostonaholic/skills --skill '*' --agent codex --global --yes
```

`~/.codex/skills/` is the legacy user directory. The current Codex docs do not list it. Cursor still reads it for compatibility, as the [Cursor skills page](https://cursor.com/docs/context/skills) says.

Each skill's `agents/openai.yaml` is the Codex display name and invocation policy.

## Goose

Goose supports this repository as an Open Plugin through `.goose-plugin/plugin.json`, which lists the published skills with `exclusive: true` so incubating skills stay out. See [Plugins](https://goose-docs.ai/docs/guides/context-engineering/plugins) and [Using Skills](https://goose-docs.ai/docs/guides/context-engineering/using-skills).

Install the plugin from GitHub:

```sh
goose plugin install https://github.com/bostonaholic/skills.git
```

Pass `--auto-update` to let Goose check for plugin updates automatically, or update on demand with:

```sh
goose plugin update bostonaholic
```

That installs to `~/.agents/plugins/bostonaholic/` and namespaces plugin skills as `bostonaholic:<name>`. Without the `goose` CLI, you can clone the repository directly into `~/.agents/plugins/bostonaholic` and update with `git pull --ff-only`.

Or install only the skills with the skills CLI:

```sh
npx skills@latest add bostonaholic/skills --skill '*' --agent goose --global --yes
```

Goose discovers user skills from `~/.agents/skills/` and `~/.config/goose/skills/`, and project skills from `.agents/skills/`.

## Gemini CLI

A Gemini extension is this repository: `gemini-extension.json` at the root, and each skill at `skills/<name>/SKILL.md`. See the [extension reference](https://geminicli.com/docs/extensions/reference/). Gemini CLI loads extensions from `~/.gemini/extensions`.

User skills are `~/.gemini/skills/<name>/` or `~/.agents/skills/<name>/`. Workspace skills are `.gemini/skills/<name>/` or `.agents/skills/<name>/`. See [Agent Skills](https://geminicli.com/docs/cli/skills/).

The skills CLI skips a skill with `metadata.internal: true`, which is how incubating skills stay out of this install:

```sh
npx skills@latest add bostonaholic/skills --skill '*' --agent gemini-cli --global --yes
```

That writes `~/.gemini/skills/<name>/`. An extension install of this repository discovers every `skills/<name>/SKILL.md`, including incubating skills. Use the skills CLI when you want the published set.

## GitHub Copilot and VS Code

Copilot reads project skills from `.github/skills/<name>/SKILL.md`, `.claude/skills/<name>/SKILL.md`, or `.agents/skills/<name>/SKILL.md`, and personal skills from `~/.copilot/skills/<name>/SKILL.md` or `~/.agents/skills/<name>/SKILL.md`. See [Adding agent skills](https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/customize-cloud-agent/add-skills) and the [VS Code Agent Skills reference](https://code.visualstudio.com/docs/agents/reference/agent-skills-reference).

```sh
gh skill install bostonaholic/skills
npx skills@latest add bostonaholic/skills --skill '*' --agent github-copilot --global --yes
```

The skills CLI `--global` install writes `~/.copilot/skills/<name>/`. Without `--global` it writes `.agents/skills/<name>/` in the project.

## Windsurf

The current [Windsurf skills page](https://docs.windsurf.com/windsurf/cascade/skills) documents Devin Local, which reads workspace skills from `.devin/skills/<name>/SKILL.md` and also from `.agents/skills/` and the legacy `.windsurf/skills/`. Global skills are `~/.config/devin/skills/<name>/` and `~/.agents/skills/`.

The skills CLI's Windsurf agent still installs to `.windsurf/skills/<name>/` in a project and `~/.codeium/windsurf/skills/<name>/` for a user. See [Supported agents](https://github.com/vercel-labs/skills/blob/main/docs/agents.md).

```sh
npx skills@latest add bostonaholic/skills --skill '*' --agent windsurf --global --yes
```

## OpenCode

OpenCode reads `~/.config/opencode/skills/<name>/SKILL.md`, plus `~/.agents/skills/` and `~/.claude/skills/`. In a project it reads `.opencode/skills/<name>/SKILL.md`, plus `.agents/skills/` and `.claude/skills/`. See [Skills](https://opencode.ai/docs/skills/).

```sh
npx skills@latest add bostonaholic/skills --skill '*' --agent opencode --global --yes
```

That writes `~/.config/opencode/skills/<name>/`. The `updating-bostonaholic-skills` skill updates copies already in that directory.

## Amp

Amp reads project skills from `.agents/skills/<name>/SKILL.md` and personal skills from `~/.config/agents/skills/` and `~/.agents/skills/`. See [Skills](https://ampcode.com/docs/customize/skills).

```sh
amp skill add https://github.com/bostonaholic/skills
npx skills@latest add bostonaholic/skills --skill '*' --agent amp --global --yes
```

`amp skill add` writes `.agents/skills/`. `--global` writes `~/.config/agents/skills/`. The skills CLI `--global` install writes the same personal directory.

## Grok Bot

Grok Bot uses the same plugins as Cursor, and a plugin installed on the account reaches every bot on it. On a Cursor team whose admin has imported this repository as a team marketplace, try that first: open **Plugins** in the Grok Bot sidebar, add `bostonaholic`, and confirm under **Settings** > **Plugins** that its skills show. Nothing is copied, and the plugin updates on its own. This path is unverified: Grok Bot's docs do not say that a plugin's skills reach the bot's skill library.

Otherwise, or when the plugin's skills do not show, copy the skills into the bot's own skill library. Run this on the bot's computer:

```sh
git clone https://github.com/bostonaholic/skills ~/bostonaholic-skills
sh ~/bostonaholic-skills/scripts/install-grok-bot.sh
```

The script copies each active skill (its `SKILL.md`, `references/`, `scripts/`, and `shared/`) to `~/agent-data/workflows/<name>/`, the library every bot on the account reads. Archived skills under `skills/deprecated/` are skipped. It replaces any existing directory with the same name, including a workflow of your own named like a skill, such as the `cr` review shortcut at `~/agent-data/workflows/cr/`; rename yours first. Rerunning replaces each copy in place, so this updates:

```sh
git -C ~/bostonaholic-skills pull
sh ~/bostonaholic-skills/scripts/install-grok-bot.sh
```

A bot that plans, writes, and researches rather than codes needs only the strategy set: `being-extremely-fucking-brief`, `composing-agent-prompts`, `conducting-deep-research`, `grooming-backlogs`, `improving-prompts`, `writing-prose`, and `writing-system-prompts`. Install only those with `--set strategy`:

```sh
sh ~/bostonaholic-skills/scripts/install-grok-bot.sh --set strategy
```

Pass `--dest <dir>` when the library lives elsewhere. Confirm the install under **Settings** > **Plugins** > **Yours**, where each skill appears in the bot's skill catalog, and in the `/` menu of a conversation.

Grok Bot has no Skill tool. A skill that calls another skill reads that skill's `SKILL.md` from the library instead, as its shared skill call rules say, so install a caller together with the skills it calls.

## Any agent, whole set

```sh
npx skills@latest add bostonaholic/skills
```

Pick the skills you want, and which agents to install them on.

## One skill

```sh
npx skills@latest add bostonaholic/skills --skill <name>
```

To update it:

```sh
npx skills@latest update <name>
```

This command installs only that skill. A skill that calls another skill names it, and stops or falls back when that skill is missing. An agent that installs named skills for you also installs the skills they call, as [For agents](#for-agents) step 3 says.

## On a schedule

`scripts/schedule.mjs` writes a GitHub Actions workflow that runs every skill whose `metadata.frequency` names `daily`, `weekly`, or `monthly` in Claude Code on that cadence.

Use it so the recurring skills, such as backlog grooming and test audits, run without anyone remembering to start them. The skills, not you, say how often they run, so regenerating the workflow picks up a skill that joins or leaves a schedule.

### Generate and install

1. Pull the latest skills, then generate from the root of your clone. Run from a subdirectory, the script finds no skills.

   ```sh
   node scripts/schedule.mjs --skip cleaning-up-sessions,freeing-disk-space > scheduled-skills.yml
   ```

2. Read the `skill:` list under each job and add to `--skip` every skill you do not want running unattended. Regenerate.
3. Copy `scheduled-skills.yml` into `.github/workflows/` of the repository the skills should run in.
4. Add an `ANTHROPIC_API_KEY` repository secret there.
5. In that repository's Actions tab, run "Scheduled skills" once by hand, choosing a cadence, to check it before the first scheduled run.

### What you get

- A "Scheduled skills" workflow with one job per cadence that has skills. Each job runs each of its skills as a separate matrix run, so one failing skill does not stop the rest.
- Each run installs the latest `bostonaholic` plugin and runs `claude -p "/bostonaholic:<skill>"`. Its log holds the skill's report.
- Skills that act on the repository do so with the job's `GITHUB_TOKEN`: they can push, open and edit issues, and comment on and merge pull requests.
- A `--skip` name that is not a skill fails with exit 1 and names it. So does a catalog with no calendar skills left.

### Before you rely on it

- Every skill runs with every tool allowed and no one to approve. A skill that normally stops for approval ends its run at that point and reports instead; one that acts without asking, such as `merging-dependabot-prs`, acts.
- `metadata.frequency` says how often a skill runs, not where. Skills that work on a developer machine, such as cleaning up worktrees, freeing disk space, updating your installed skills, or reading local session transcripts, do nothing useful on a runner. Skip them.
- Each run spends API credit on the key in `ANTHROPIC_API_KEY`.
- The plugin is not pinned, so a scheduled run uses whatever version is published that day.
- To change when a cadence runs, edit its `cron:` line in the generated file, then copy that line's value into its job's `if:`. The job matches the cron string exactly, so editing only one of the pair stops that job from running.

## For agents

An agent installing on a user's behalf:

1. In Claude Code, run the `claude plugin` install commands in the `sh` block above. In Cursor, run the Cursor clone command above. In Goose, run `goose plugin install https://github.com/bostonaholic/skills.git` when the `goose` CLI is on PATH, or clone into `~/.agents/plugins/bostonaholic`. In Grok Bot, run the Grok Bot install commands above on the bot's computer, adding `--set strategy` when the bot does not write code; add the plugin instead only when the account's team marketplace offers it.
2. Elsewhere, install without prompts. When the user names skills instead of the whole set, do step 3 first: it builds the `--skill` list and the agents for this command. Otherwise run `npx skills@latest add bostonaholic/skills --skill '*' --agent <agent> --yes`. Pass `--agent '*'` to install on every agent. Add `--global` for a user-level install; ask the user which scope they want if they did not say.
3. When the user names skills instead of the whole set, also install the skills they call. Build the list before you install anything:
   1. Start a list with the named skills. When a named skill has no `skills/<name>/SKILL.md`, or that file sets `metadata.status` to `incubating`, tell the user it is not an active skill in this repository, and run nothing.
   2. In an up-to-date copy of this repository, read every `.md` file in each listed skill's directory, `references/` included. With no copy, clone the repository to a temporary directory. When the clone fails, stop and report it.
   3. Add each name written with exactly the phrase "call the Skill tool with `<name>`" when `skills/<name>/SKILL.md` exists, that file does not set `metadata.status` to `incubating`, and the name is not on the list. Match the phrase in any letter case, so "Call the Skill tool with" at the start of a sentence counts. The phrase can also wrap across lines, even between two of its words.
   4. Do sub-steps 2 and 3 for each newly added skill. Stop when a pass adds no name.
   5. Name each target agent, as step 2's `--agent <agent>` does. Never pass `--agent '*'`. When the user asks for every agent, ask which agents they use, and run no command until they answer.
   6. For each agent, drop each called skill that `npx skills@latest list --global --agent <agent>` shows. For a project-level install, also drop each one `npx skills@latest list --agent <agent>` shows. Keep every named skill, even one that `list` shows: the command installs it again, as step 2 does.
   7. Run step 2's command once per agent, with that agent in `--agent` and one `--skill <name>` per skill left for it. When `list` or `add` exits non-zero, stop and report the command and its output; do not guess what is installed, and do not fall back to `--skill '*'`. Tell the user which called skills you added on each agent, or that you added none.
4. Install one way per agent, never two. The subagents in `agents/` come only with the Claude Code or Cursor plugin.
5. Confirm the install: `claude plugin list` shows `bostonaholic@skills`, `~/.cursor/plugins/local/bostonaholic/.cursor-plugin/plugin.json` exists, `~/.agents/plugins/bostonaholic/.goose-plugin/plugin.json` exists for a Goose plugin install, `ls ~/agent-data/workflows` lists the skills on a Grok Bot computer, or `npx skills@latest list` shows the skills.
6. Tell the user to restart the agent so it loads the new skills.
