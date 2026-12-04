---
tags: [readonly, no-agent]
allowed_tools: [Read, Grep, Glob, Skill, TodoWrite]
max_turns: 20
timeout_seconds: 600
append_system_prompt: |
  The shell, Write, and Edit tools are unavailable in this session. Give the content of each change you would make in the reply instead.
---

Our browser platformer feels dead. Fix the feel, do not change the levels or the rules.

- Walking off a ledge and pressing jump two frames later does nothing.
- Pressing jump three frames before landing does nothing.
- Hitting an enemy just removes it: no pause, no flash, no shake.
- The player lands with no reaction at all.

```js
function update(dt) {
  if (input.jumpPressed && player.onGround) player.vy = -JUMP_SPEED;
  player.vy += GRAVITY * dt;
  player.y += player.vy * dt;
  player.onGround = collideGround(player);
  for (const enemy of enemies) {
    if (hits(player.sword, enemy)) enemies.delete(enemy);
  }
}
```
