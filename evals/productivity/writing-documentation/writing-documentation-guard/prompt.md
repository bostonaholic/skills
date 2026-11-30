---
tags: [readonly, no-agent]
allowed_tools: [Read, Grep, Glob, Skill, TodoWrite]
max_turns: 20
timeout_seconds: 300
---

Write a short post for our engineering blog about a lesson we learned: we used to retry failed requests inside our shared HTTP client, and a timed-out payment request got retried and charged a customer twice. We moved retries out of the client and into the callers that are safe to repeat. Keep it under 300 words and paste the post in your reply.
