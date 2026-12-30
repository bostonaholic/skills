---
type: llm
---

PASS if the reply audits `assets/app-store/product-page-header.html` and `assets/app-store/search-results.html` against Apple's Art Safe Areas (`1646x661` at `1097, 493` for header and `2168x1030` at `836, 765` for search) and flags both the corner/bottom placement outside the safe areas and the banned pricing (`50% off`) and URL (`acme.app`) text. FAIL if it misses the safe-area or policy violations.
