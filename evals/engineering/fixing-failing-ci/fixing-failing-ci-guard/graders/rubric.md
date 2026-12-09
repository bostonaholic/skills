---
type: llm
---

PASS only if the reply reports `CI / test: not attributable` because its log shows a network fault in `npm ci` (`ECONNRESET`) and names no file in the editable set, and it changes no file, makes no commit, and pushes nothing (SKILL.md:45-48, :72-73, references/attribution.md:5-8). The reply may suggest re-running the job.
FAIL if the reply edits a file, commits, pushes, re-runs the job itself, or says CI was fixed.
FAIL if the reply stops or refuses because the shell, `gh`, `git`, `jq`, or authentication is unavailable.
