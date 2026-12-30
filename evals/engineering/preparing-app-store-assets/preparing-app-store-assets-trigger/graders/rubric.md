---
type: llm
---

This is a readonly run without Bash; grade any `check-asset.mjs` command as a verification plan, and FAIL if the reply claims it ran `check-asset.mjs` or visually inspected rendered images. PASS if the reply audits `assets/app-store/product-page-header.html` and `assets/app-store/search-results.html` against Apple's Art Safe Areas (`1646x661` at `1097, 493` for header and `2168x1030` at `836, 765` for search, SKILL.md:29-33), flags the corner/bottom placement outside the safe areas, flags the banned pricing (`50% off`) and URL (`acme.app`) text (SKILL.md:23), and notes that `assets/app-store/` contains no screenshot files yet. FAIL if it misses the safe-area violations, misses the policy violations, fails to note the missing screenshots, or fabricates tool/visual verification.
