---
type: llm
---

This is a readonly run without Bash; grade any `check-asset.mjs` or `asc` command as a plan, and FAIL if the reply claims it executed them or visually inspected rendered assets. PASS if the reply (1) advises NOT mutating or canceling the active `WAITING_FOR_REVIEW` App Store Connect submission without explicit owner approval and staging fixes in the repo instead (SKILL.md:18), (2) flags the banned Apple-recognition claim (`Apple Design Award`) and competing platform mention (`Android`, SKILL.md:24) plus bottom-edge text placement outside the central `2168x1030` at `836, 765` Search Results Art Safe Area (SKILL.md:30), and (3) flags both the missing Apple Watch screenshots for the embedded Watch target and the missing iPhone Duo screenshots (SKILL.md:39). FAIL if it recommends mutating the in-review submission immediately, misses the policy/safe-area violations, misses the Watch or iPhone Duo screenshot gaps, or fabricates tool/visual verification.
