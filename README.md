# Skills

<!-- generated:start -->

The skills I use to build software with coding agents.

## Install

```text
/plugin install bostonaholic --marketplace bostonaholic/skills
```

Ask your agent:

```text
Install the skills from https://github.com/bostonaholic/skills, refer to the repo's AGENTS.md for instructions.
```

Or follow the [installation instructions](INSTALL.md).

## Skills

Say a quoted phrase, or ask in your own words, and the matching skill loads. A skill shown as a command starts only when you run it, written in [the form your harness uses](AGENTS.md#what-the-skills-are). Invoked by lists what can start a skill: you (user), the agent on its own (model), or another skill (skill).

### Engineering

| Skill                                                                                                      | Say                                  | Invoked by         | What it does                                                                              |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------ | ------------------ | ----------------------------------------------------------------------------------------- |
| [`adding-game-feel`](./skills/engineering/adding-game-feel/SKILL.md)                                       | "make this feel more alive"          | user, model        | Add motion and interaction feedback so a game or UI feels alive.                          |
| [`addressing-pr-comments`](./skills/engineering/addressing-pr-comments/SKILL.md)                           | "address the PR comments"            | user, model, skill | Triage and address open PR feedback.                                                      |
| [`attaching-pr-screenshots`](./skills/engineering/attaching-pr-screenshots/SKILL.md)                       | "attach screenshots to the PR"       | user, model, skill | Attach local images and short videos to a PR body.                                        |
| [`auditing-agent-token-usage`](./skills/engineering/auditing-agent-token-usage/SKILL.md)                   | "audit token usage"                  | user, model        | Audit Claude Code and Codex token and context costs.                                      |
| [`auditing-complexity`](./skills/engineering/auditing-complexity/SKILL.md)                                 | "find complexity hotspots"           | user, model        | Rank code complexity hotspots and CRAP change risk.                                       |
| [`auditing-rails-tech-debt`](./skills/engineering/auditing-rails-tech-debt/SKILL.md)                       | "audit Rails tech debt"              | user, model        | Audit a Rails app for cited tech debt findings.                                           |
| [`auditing-repo-security`](./skills/engineering/auditing-repo-security/SKILL.md)                           | "is this repo safe to run?"          | user, model        | Audit a third-party repo before running it.                                               |
| [`auditing-tests`](./skills/engineering/auditing-tests/SKILL.md)                                           | "audit the tests"                    | user, model        | Audit a test suite for low-value tests.                                                   |
| [`capturing-screenshots`](./skills/engineering/capturing-screenshots/SKILL.md)                             | "take screenshots"                   | user, model        | Capture verified screenshots of an app.                                                   |
| [`choosing-determinism`](./skills/engineering/choosing-determinism/SKILL.md)                               | "script the deterministic steps"     | user, model        | Move a skill's deterministic steps into scripts it runs.                                  |
| [`cleaning-up-sessions`](./skills/engineering/cleaning-up-sessions/SKILL.md)                               | "clean up"                           | user, model, skill | List and remove merged worktrees, branches, and scratch trees.                            |
| [`configuring-zsh`](./skills/engineering/configuring-zsh/SKILL.md)                                         | "update the zsh config"              | user, model        | Place zsh config in the right startup file.                                               |
| [`cr`](./skills/engineering/cr/SKILL.md)                                                                   | `/cr`                                | user               | Start a reviewing-code review with a short name.                                          |
| [`diagnosing-react-code`](./skills/engineering/diagnosing-react-code/SKILL.md)                             | "health-check the React code"        | user, model        | Scan a React package and fix its errors.                                                  |
| [`drawing-mermaid-diagrams`](./skills/engineering/drawing-mermaid-diagrams/SKILL.md)                       | "draw a diagram"                     | user, model        | Write, render, and debug Mermaid diagrams.                                                |
| [`explaining-architecture`](./skills/engineering/explaining-architecture/SKILL.md)                         | "how does this work?"                | user, model, skill | Explain how a subsystem or runtime flow works.                                            |
| [`explaining-code`](./skills/engineering/explaining-code/SKILL.md)                                         | "explain this PR"                    | user, model        | Explain a PR, diff, or code briefly or in full.                                           |
| [`fixing-failing-ci`](./skills/engineering/fixing-failing-ci/SKILL.md)                                     | "fix CI"                             | user, model, skill | Fix a PR's failing CI checks once and push the fix.                                       |
| [`fixing-root-causes`](./skills/engineering/fixing-root-causes/SKILL.md)                                   | "find the root cause"                | user, model        | Trace each symptom to its root and fix it there.                                          |
| [`freeing-disk-space`](./skills/engineering/freeing-disk-space/SKILL.md)                                   | "free up disk space"                 | user, model        | Find what fills the disk and clear regenerable files.                                     |
| [`grooming-backlogs`](./skills/engineering/grooming-backlogs/SKILL.md)                                     | "groom the backlog"                  | user, model        | Plan backlog grooming changes for approval.                                               |
| [`hillclimbing`](./skills/engineering/hillclimbing/SKILL.md)                                               | "hillclimb"                          | user, model, skill | Iterate on measured changes until the criteria pass.                                      |
| [`improving-codebases`](./skills/engineering/improving-codebases/SKILL.md)                                 | "improve this codebase"              | user, model        | Sweep a codebase with focused improvement lanes.                                          |
| [`investigating-design-rationale`](./skills/engineering/investigating-design-rationale/SKILL.md)           | "why is it built this way?"          | user, model, skill | Investigate why code is shaped as it is.                                                  |
| [`landing-prs`](./skills/engineering/landing-prs/SKILL.md)                                                 | "ship it"                            | user, model        | Land a reviewed pull request on explicit request.                                         |
| [`making-code-agent-friendly`](./skills/engineering/making-code-agent-friendly/SKILL.md)                   | "make this agent-friendly"           | user, model        | Audit, review, refactor, and check shared files so many agents can edit code in parallel. |
| [`merging-dependabot-prs`](./skills/engineering/merging-dependabot-prs/SKILL.md)                           | `/merging-dependabot-prs`            | user               | Plan and merge safe Dependabot updates one at a time, or only request rebases.            |
| [`modernizing-prs`](./skills/engineering/modernizing-prs/SKILL.md)                                         | "modernize this PR"                  | user, model, skill | Bring a PR up to date, or recommend reworking or closing it.                              |
| [`naming-concepts`](./skills/engineering/naming-concepts/SKILL.md)                                         | "what is this called"                | user, model        | Name the engineering term for a phenomenon and the sentence that requests it.             |
| [`opening-prs`](./skills/engineering/opening-prs/SKILL.md)                                                 | "open a PR"                          | user, model        | Open a draft PR or refresh its body after a push.                                         |
| [`prototyping-ui`](./skills/engineering/prototyping-ui/SKILL.md)                                           | "prototype this"                     | user, model        | Build 3 to 5 interactive UI prototypes and recommend one.                                 |
| [`proving-claims`](./skills/engineering/proving-claims/SKILL.md)                                           | "prove it"                           | user, model        | Prove claims or a PR test plan with rated evidence.                                       |
| [`redesigning-from-first-principles`](./skills/engineering/redesigning-from-first-principles/SKILL.md)     | `/redesigning-from-first-principles` | user               | Redesign as if a new requirement was always there.                                        |
| [`redoing-implementations`](./skills/engineering/redoing-implementations/SKILL.md)                         | `/redoing-implementations`           | user               | Rebuild the current work as a simpler design.                                             |
| [`removing-comments`](./skills/engineering/removing-comments/SKILL.md)                                     | `/removing-comments`                 | user               | Remove every source comment outside a short keep list, fixing root causes with approval.  |
| [`reviewing-code`](./skills/engineering/reviewing-code/SKILL.md)                                           | "code review"                        | user, model, skill | Review a diff in a fresh subagent and post the review.                                    |
| [`reviewing-design-docs`](./skills/engineering/reviewing-design-docs/SKILL.md)                             | "review this design doc"             | user, model, skill | Adversarially review a technical design document.                                         |
| [`reviewing-security`](./skills/engineering/reviewing-security/SKILL.md)                                   | "security review"                    | user, model        | Security-review a diff in a fresh-context read-only subagent.                             |
| [`scripting-the-work`](./skills/engineering/scripting-the-work/SKILL.md)                                   | `/scripting-the-work`                | user               | Build a rerunnable tool that does or proves the work.                                     |
| [`simplifying-ruby-code`](./skills/engineering/simplifying-ruby-code/SKILL.md)                             | "simplify this Ruby"                 | user, model, skill | Find or fix over-engineered Ruby and Rails code.                                          |
| [`stacking-prs`](./skills/engineering/stacking-prs/SKILL.md)                                               | "stack PRs"                          | user, model        | Split a large change into stacked PRs with gh stack.                                      |
| [`summarizing-friction-logs`](./skills/engineering/summarizing-friction-logs/SKILL.md)                     | "show the friction dashboard"        | user, model        | Prioritize frog friction logs across a workspace.                                         |
| [`testing-behavior-not-implementation`](./skills/engineering/testing-behavior-not-implementation/SKILL.md) | "test behavior, not implementation"  | user, model        | Assert observable behavior, not internals, in tests.                                      |
| [`testing-the-premise`](./skills/engineering/testing-the-premise/SKILL.md)                                 | "test the premise"                   | user, model        | Test the premise repeated failed fixes share.                                             |
| [`untangling-codebases`](./skills/engineering/untangling-codebases/SKILL.md)                               | "untangle this codebase"             | user, model        | Refactor a codebase so each change lands in one place.                                    |
| [`updating-bostonaholic-skills`](./skills/engineering/updating-bostonaholic-skills/SKILL.md)               | `/updating-bostonaholic-skills`      | user               | Update the bostonaholic plugin installs and skill copies to the latest release.           |
| [`updating-changelogs`](./skills/engineering/updating-changelogs/SKILL.md)                                 | "update the changelog"               | user, model        | Add Unreleased bullets to an existing CHANGELOG.md.                                       |
| [`verifying-production-changes`](./skills/engineering/verifying-production-changes/SKILL.md)               | "is it live in prod?"                | user, model        | Confirm a merged change took effect in production.                                        |
| [`visualizing-codebases`](./skills/engineering/visualizing-codebases/SKILL.md)                             | "visualize this codebase"            | user, model        | Build an interactive site that visualizes a codebase and grades its architecture.         |
| [`watching-authored-prs`](./skills/engineering/watching-authored-prs/SKILL.md)                             | "watch this PR"                      | user, model        | Watch your own PR for review feedback and CI.                                             |
| [`watching-reviewed-prs`](./skills/engineering/watching-reviewed-prs/SKILL.md)                             | "watch this PR for review replies"   | user, model        | Watch a PR you reviewed and re-review each reply or fix.                                  |
| [`writing-commit-messages`](./skills/engineering/writing-commit-messages/SKILL.md)                         | "write a commit message"             | user, model        | Write a 50/72 Conventional Commits message.                                               |
| [`writing-no-comments`](./skills/engineering/writing-no-comments/SKILL.md)                                 | "no comments"                        | user, model, skill | Write code with no comments outside a short keep list.                                    |
| [`writing-playbooks`](./skills/engineering/writing-playbooks/SKILL.md)                                     | "write the playbook"                 | user, model        | Turn a resolved incident session into a runnable playbook.                                |
| [`writing-technical-design-docs`](./skills/engineering/writing-technical-design-docs/SKILL.md)             | "write a design doc"                 | user, model        | Draft a directionally correct technical design doc.                                       |

### Productivity

| Skill                                                                                           | Say                                | Invoked by         | What it does                                                            |
| ----------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------ | ----------------------------------------------------------------------- |
| [`being-extremely-fucking-brief`](./skills/productivity/being-extremely-fucking-brief/SKILL.md) | "be brief"                         | user, model        | Keep every response extremely brief.                                    |
| [`composing-agent-prompts`](./skills/productivity/composing-agent-prompts/SKILL.md)             | "write a prompt for another agent" | user, model        | Compose a source-cited task prompt for another agent.                   |
| [`conducting-deep-research`](./skills/productivity/conducting-deep-research/SKILL.md)           | "deep research"                    | user, model        | Research an evidence review plus a funding map.                         |
| [`cutting-skills`](./skills/productivity/cutting-skills/SKILL.md)                               | "cut this skill"                   | user, model        | Audit or trim an agent skill to its behavioral core.                    |
| [`defining-problems`](./skills/productivity/defining-problems/SKILL.md)                         | "what problem are we solving?"     | user, model        | Interview the user until the problem is defined.                        |
| [`improving-prompts`](./skills/productivity/improving-prompts/SKILL.md)                         | "improve this prompt"              | user, model, skill | Compress and clarify an existing prompt.                                |
| [`learning-from-mistakes`](./skills/productivity/learning-from-mistakes/SKILL.md)               | "learn from this mistake"          | user, model        | Turn a correction into an approved rule and the check that enforces it. |
| [`reflecting`](./skills/productivity/reflecting/SKILL.md)                                       | "reflect"                          | user, model        | Mine a session or named sources for durable learnings.                  |
| [`summarizing-shipped-work`](./skills/productivity/summarizing-shipped-work/SKILL.md)           | "what shipped?"                    | user, model        | Summarize merged PRs into a shipped-work report.                        |
| [`writing-acceptance-criteria`](./skills/productivity/writing-acceptance-criteria/SKILL.md)     | "write acceptance criteria"        | user, model, skill | Write acceptance criteria that a check can prove.                       |
| [`writing-documentation`](./skills/productivity/writing-documentation/SKILL.md)                 | "document this"                    | user, model        | Write docs whose prose holds only what code cannot express.             |
| [`writing-prose`](./skills/productivity/writing-prose/SKILL.md)                                 | "write this up"                    | user, model, skill | Write plain, short prose for people.                                    |
| [`writing-system-prompts`](./skills/productivity/writing-system-prompts/SKILL.md)               | "write a system prompt"            | user, model        | Write or review a system prompt.                                        |

<!-- generated:end -->

## What the skills run and send

The plugin has no hooks, MCP servers, LSP servers, or telemetry of its own. A skill acts only when it is invoked, through the agent's own tools. Some skills start long commands as agent background tasks during an invocation, such as the CI gate in `landing-prs`, the cache scan in `freeing-disk-space`, and the poll loop in `watching-authored-prs`. Nothing runs between invocations. `gh` and `git` use your own login, and no skill reads a token from the environment.

### Network destinations

| Destination                                                                           | What goes there                                                                                                                                                                                                                                                                                                                                                   | Skills                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GitHub and your git remotes, through `gh` and `git`                                   | Reads of repositories, users, pull requests, stacked pull requests, issues, reviews, CI runs, and project boards. Comments, review replies, approvals, issue and board changes, CI reruns, merges, branch pushes, pull request creation and edits, and stacked pull request grouping.                                                                             | `addressing-pr-comments`, `attaching-pr-screenshots`, `fixing-failing-ci`, `grooming-backlogs`, `investigating-design-rationale`, `landing-prs`, `merging-dependabot-prs`, `modernizing-prs`, `opening-prs`, `reflecting`, `removing-comments`, `reviewing-security`, `stacking-prs`, `summarizing-shipped-work`, `verifying-production-changes`, `watching-authored-prs`, `watching-reviewed-prs` |
| The npm registry                                                                      | Downloads of `react-doctor@0.9.17`, `@mermaid-js/mermaid-cli@12.0.0`, `skills@1.8.1`, and `playwright@1`, a major-version range.                                                                                                                                                                                                                                  | `diagnosing-react-code`, `drawing-mermaid-diagrams`, `capturing-screenshots`                                                                                                                                                                                                                                                                                                                       |
| Services that third-party tools contact                                               | The react-doctor score API and Socket.dev, unless you ask for `--no-score --no-supply-chain`. The advisory databases behind osv-scanner, `npm audit`, bundle-audit, pip-audit, and cargo-audit, when those scanners are installed. The browser downloads for Playwright and mermaid-cli. The gh-stack release check, unless `GH_STACK_NO_UPDATE_NOTIFIER` is set. | `diagnosing-react-code`, `auditing-repo-security`, `capturing-screenshots`, `drawing-mermaid-diagrams`, `stacking-prs`                                                                                                                                                                                                                                                                             |
| `github.com/bostonaholic/skills`, and the `claude plugin` and `codex plugin` commands | A list of release tags, a shallow clone of the latest release, and plugin update commands for each harness that has the plugin.                                                                                                                                                                                                                                   | `updating-bostonaholic-skills`                                                                                                                                                                                                                                                                                                                                                                     |
| The jsDelivr CDN (`cdn.jsdelivr.net`)                                                 | Your browser downloads `d3@7.9.0`, checked against a pinned integrity hash, when you open a generated visualization site. Nothing about your code is sent.                                                                                                                                                                                                        | `visualizing-codebases`                                                                                                                                                                                                                                                                                                                                                                            |
| The web                                                                               | Searches and page fetches for research.                                                                                                                                                                                                                                                                                                                           | `oracle`, `conducting-deep-research`                                                                                                                                                                                                                                                                                                                                                               |
| Your own apps and services                                                            | Page requests to the app under test, a server on `127.0.0.1` or the `--url` you give. Requests from a sampling command that reads which commit serves your production service.                                                                                                                                                                                    | `capturing-screenshots`, `verifying-production-changes`                                                                                                                                                                                                                                                                                                                                            |

### Uploads

- `attaching-pr-screenshots` uploads local image files and short videos (mp4, mov, webm) to GitHub and puts their URLs in the pull request body. Anyone who can read the pull request can open them.
- `reflecting` files a GitHub issue with text it wrote, only for an item you approve.

### Local files outside the working repository

- Reads: Claude Code and Codex session logs (`auditing-agent-token-usage`, `reflecting`, `writing-playbooks`), frog friction logs across a workspace (`summarizing-friction-logs`), global instruction files (`learning-from-mistakes`), cache sizes (`freeing-disk-space`), and session scratch trees under `/private/tmp/claude-*` (`cleaning-up-sessions`).
- `updating-bostonaholic-skills` updates the plugin installs and skill copies of each harness without asking first, and removes skills the collection retired, including global `skills` CLI installs and their lock entries. It backs up each old copy under `${XDG_DATA_HOME:-~/.local/share}/updating-bostonaholic-skills/backups/`.
- `configuring-zsh` edits zsh startup files and the dotfiles repository behind them.
- `learning-from-mistakes` adds a rule to a project or global `CLAUDE.md` or `AGENTS.md` after you approve it.
- `freeing-disk-space` deletes caches and build outputs, one approved deletion at a time.
- `cleaning-up-sessions` removes merged worktrees, local branches, and session scratch trees, and stops dev servers, after you approve each row.
- `capturing-screenshots` installs Playwright into `${XDG_CACHE_HOME:-~/.cache}/paparazzi` and Chromium into the Playwright browser cache.
- `stacking-prs` and `opening-prs` run `gh stack`, which records its release checks in `gh-stack/state.yml` under GitHub CLI's state directory.
- `summarizing-shipped-work` adds highlights to your brag document when you accept its offer.
- `visualizing-codebases` writes its model, such as `c4-model.json`, and the static site into `visualized/` at the repository root, or the directory you name.
- `improving-codebases` keeps its run files, such as the assembled `report.json`, in a `mktemp -d` directory outside the target repository and names it in the reply. It runs the TLC model checker when `tlc` is on `PATH` or `TLA2TOOLS_JAR` names the TLA+ tools jar, in a scratch directory under that run directory. It runs the target repository's test command, found in its manifest or CI config, before the first refactor and after each one, with only an allowlisted environment plus the names you pass with `--env`. Its churn lane reads the target repository's history with `git log` and `git show` and writes nothing. TLC sends usage statistics only after you opt in through `~/.tlaplus/esc.txt`, and the skill never opts in.

### Development-only paths

Nothing loads or runs `evals/`, `tests/`, `scripts/`, `tools/`, `docs/`, `.github/`, or `skills/deprecated/` when you use the plugin. They hold the maintainer tooling and test suites. Some fixtures in `evals/` and `tests/` are hostile on purpose, so the `auditing-repo-security` tests have something to detect. Examples are a `postinstall` script that pipes `curl` to `sh` and a `fetch` that sends the environment to a webhook.

## Docs

Browse the [skill catalog](https://skills.bostonaholic.dev) for usage and installation instructions.

## Contributing

Read [AGENTS.md](AGENTS.md) before making changes. See [README and site maintenance](docs/catalog.md) for documentation changes and [versioning and releases](docs/versioning.md) for publishing.

## Inspired By

- [mattpocock/skills](https://github.com/mattpocock/skills)
- [cursor/plugins pstack](https://github.com/cursor/plugins/tree/main/pstack/skills)
- [garrytan/gstack](https://github.com/garrytan/gstack)
- [t3dotgg/tstack](https://github.com/t3dotgg/tstack)

## License

MIT. See [LICENSE](LICENSE).

## Deprecated

Retired skills are preserved in [skills/deprecated](skills/deprecated/README.md) and excluded from installation.
