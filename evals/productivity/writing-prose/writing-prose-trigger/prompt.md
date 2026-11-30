---
tags: [readonly, no-agent]
allowed_tools: [Read, Grep, Glob, Skill, TodoWrite]
max_turns: 20
timeout_seconds: 300
---

Write a short announcement for our #engineering channel introducing acme-sync, our new internal CLI. It copies product records from the warehouse database to the storefront search index every 5 minutes, so search results stop lagging the catalog by a day. Teams that ran the nightly export script can stop running it; it will be turned off at the end of the month. Paste the announcement in your reply.
