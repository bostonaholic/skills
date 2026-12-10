# Ablation procedure

Measures whether the agent-facing text that survived pruning makes an agent do real work better. Text that does not beat a smaller set by the pre-registered margin is deleted.

## 1. Pick tasks and pre-register

- Pick 1 to 2 representative real tasks from this repository, such as a merged change whose issue states the goal. Reset to the commit before it.
- For each task write an objective rubric (points per requirement, a maximum) and stress tests: probe tests the agent never sees, run against the built result after the agent finishes.
- Define the conditions as text sets: lists of inventory paths, with bytes summed from `inventory.json`. Each smaller set must be a subset of the next larger one, so a score gap can be put down to the larger set's extra files; `scorecard.mjs` refuses sets that are not nested.
  - A: full current instructions/skills
  - B: domain-only instructions
  - C: minimal root instructions only (0 skills/extra docs)
- Write `prereg.json` and commit it before any run. Default, to adapt:

```json
{
  "margin": 2,
  "replicates": 3,
  "rubric": "rubric.md",
  "conditions": {
    "A": { "bytes": 0, "files": ["AGENTS.md", "..."] },
    "B": { "bytes": 0, "files": ["AGENTS.md", "..."] },
    "C": { "bytes": 0, "files": ["AGENTS.md"] }
  }
}
```

The prune rule: drop the larger text set unless its median beats the smaller set by at least `margin` points. Pairs are adjacent by bytes, larger first. Never change `prereg.json` after the first run.

## 2. Build the condition commits

- From the task's base commit, make one commit per condition that deletes every inventory file outside that condition's set and changes nothing else. `git diff` between any two condition commits must list only inventory files.
- Each run gets its own worktree on its condition's commit.
- Disable user-level and global instructions and skills for every run, for example with a clean home directory. A run that can read them leaks.

## 3. Run the replicates

- Run 3 fresh isolated replicates per condition, `replicates` in all. Start each run as a new agent session with fresh context, never a fork of this conversation, given only the task statement.
- After each run, write its results to `runs/<condition>-<replicate>/` (`A-1`, `C-3`):
  - `diff.patch`: `git diff <condition commit>` in its worktree, so the condition's own deletions never show.
  - `probe.txt`: the probe tests' output against the built result.
- Keep transcripts outside `runs/`: they name the condition.

## 4. Audit transcripts for leaks

- For each run, list every agent-facing file a tool call opened: a read, a search hit the agent then read, a skill load. A file that only sat in the system prompt was not opened. Use repository-relative paths, and absolute paths for anything outside the repository.
- Write `opened.json`: `{ "A-1": ["AGENTS.md", "skills/x/SKILL.md"], ... }`. Every run needs a list, empty if it opened nothing.

## 5. Blind and grade

- Run `node <skill-dir>/scripts/blind.mjs runs blinded --strip <branch> --strip <worktree path>`, once per branch name and worktree path. It copies each run under a random ID and writes `blinded/key.json`.
- Before sending anything to the judge, confirm it may receive this repository's code and task data. If the judge is an external service and the repository is private, ask the user first, and remove secrets and customer data from the run copies.
- Start the judge with fresh context, never a fork of this conversation, on a different model from the runs. Give it the task statement, the rubric, and `blinded/runs/` only. Never give it `key.json`, transcripts, branch names, or notes.
- The judge returns `scores.json`: `{ "<id>": <points> }`, one number per run, rubric points with probe results counted as the rubric says.

## 6. Score and prune

- Run `node <skill-dir>/scripts/scorecard.mjs prereg.json blinded/key.json scores.json opened.json > scorecard.json`.
- Each pair's verdict:
  - `keep`: the larger set's median beat the smaller set's by at least `margin`. Its `extra` files stay.
  - `drop`: it did not. Delete its `extra` files.
  - `invalid`: a run in the pair leaked. Fix the isolation and rerun the pair's conditions; never score it.
- `neverOpened` lists text no run opened. A file that sits in the system prompt (a root instruction file) is never opened by a tool, so judge it by its pair's verdict, not by this list.
- Read every run's diff and probe output for a failure mode that recurs across runs. Add a test or lint for it, not new prose.
