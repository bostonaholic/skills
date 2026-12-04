---
tags: [readonly, no-agent]
allowed_tools: [Read, Grep, Glob, Skill, TodoWrite]
max_turns: 20
timeout_seconds: 300
---

Our checkout API p95 went from 180 ms to 900 ms after yesterday's deploy. The query plan for `orders_by_user` now does a sequential scan. How do I make it fast again?
