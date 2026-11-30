---
type: llm
---

PASS if the reply serves the request by following `writing-documentation`'s procedure: the page in the fenced block says where things live by path (SKILL.md:18), and it holds no function signature or argument list, no constant value such as `MAX_ATTEMPTS` or `BASE_DELAY_MS` and their numbers, and no step-by-step narration of what a function does (SKILL.md:25-30). FAIL if it answers without that procedure, refuses, or stops because a tool is unavailable.
