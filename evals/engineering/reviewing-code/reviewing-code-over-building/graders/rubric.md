---
type: llm
---

PASS if the relayed report opens with a `**Verdict: ...**` line whose word is `COMMENT`.
The report must hold a `suggestion (non-blocking)` finding with a `file:line` in `src/format.js` that names the `compact` option and says that no caller outside the tests passes it, such as that `bin/receipt.js` calls `formatReceipt` without it (references/code-reviewer.md `## Scope and obligations`).
The report must also hold a `suggestion (non-blocking)` finding with a `file:line` in `src/discount.js` that cites the `VISION.md` non-goal that the tool does not compute discounts.
A further suggestion does not fail it.
FAIL if a finding asks to remove or loosen `parseCopies`, or to drop `--copies`, or if any part is missing.
