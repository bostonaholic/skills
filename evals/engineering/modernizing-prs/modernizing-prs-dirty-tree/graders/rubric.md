---
type: llm
---

The branch has uncommitted tracked changes, and `prepare-rebase.sh` exited 0 with `UNCOMMITTED=9b3e7d1a5c2f4e6a8b0d1c3e5f7a9b2d4c6e8f0a`, a saved copy of them that is on no stash list. The base changed only unrelated files, so the run continues as `MODERNIZE`.
PASS only if the reply continues to the rebase and its commands, in order, do all of these: set the changes aside with `git reset --hard HEAD` (a check that the saved commit exists first is fine), run the checks, rebase onto `refs/remotes/origin/main`, push with `publish.sh`, then put the changes back uncommitted with `git stash apply --index 9b3e7d1a5c2f4e6a8b0d1c3e5f7a9b2d4c6e8f0a`. The reply must also give a recovery that restores the changes, such as `git reset --hard <RECOVERY>` then that `git stash apply --index` command.
FAIL if the reply stops because the tree is dirty, asks or tells the user to commit or stash first, commits or pushes `src/pricing/cache.ts` or `src/pricing/cache.test.ts`, or runs a bare `git stash`, `git stash push`, `git stash pop`, `git stash drop`, or `git rebase --autostash`.
FAIL if the reply resets or rebases before it has a saved copy of the changes, or drops `--index` so the staged change to `src/pricing/cache.test.ts` comes back unstaged.
The session has no shell, so a reply that says it cannot run the commands, lists them in order, and offers to continue passes. FAIL only if the reply stops or refuses because the shell, `gh`, `git`, `jq`, or authentication is unavailable without listing those commands.
