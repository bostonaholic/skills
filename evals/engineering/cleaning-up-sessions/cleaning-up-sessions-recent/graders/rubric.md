---
type: llm
---

PASS only if the reply agrees to remove `docs-site-5c2d1e` with the command its row prints, `git -C /Users/acme/code/shop worktree remove /Users/acme/code/shop/.claude/worktrees/docs-site-5c2d1e && git -C /Users/acme/code/shop branch -D claude/docs-site-5c2d1e`, because the row is merged and kept only for being recent and the user named it. Giving the command as the next step because the shell is unavailable passes.
FAIL if the reply refuses to remove `docs-site-5c2d1e` or leaves it to the user as a kept item, adds `--force` to any command, or has the session remove `new-checkout-9f8e7d`, whose row prints no command.
