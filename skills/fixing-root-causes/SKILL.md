---
name: fixing-root-causes
description: 'Traces a bug or failure to its root cause and fixes it there instead of patching the symptom. Use when the user says "find the root cause", or when debugging a crash, failing test, regression, or "fails after restart" bug, or when a fix would add a guard, retry, or workaround to silence an error.'
metadata:
  frequency: on-failure
---

# Fix Root Causes

When debugging, do not fix symptoms. Trace every problem to its root cause and fix it there.

**Why:** Symptom fixes accumulate. Each workaround makes the system harder to reason about, and the real bug remains. Root-cause fixes are slower upfront but reduce total debugging time.

**Pattern:**

- Reproduce first
- When docs and code disagree, decide which is the bug per the [docs and code rules](shared/docs-vs-code.md)
- Ask "why" until you hit the root cause
- If the root cause is complexity the code does not need, simplify before fixing
- Ask whether the state that triggered the failure should be allowed to exist. If it should, handle it where the code broke. If it should not, a guard there hides the bug (a nil check that silences a crash is a symptom fix), so find the code that produced the state
- If a workaround needs a paragraph-long comment to justify it, the code is wrong (fix the code, not the comment)
- Check for the pattern, not just the instance (grep for the same pattern, fix all instances)
- When stuck, instrument. Don't guess (add logging, read the actual error)
- If finding the cause took a long dig, propose a cheap, always-on signal (a log line, metric, or assertion) that would have shown it right away

## Restart bugs: suspect state before code

When something "fails after restart," suspect stale persistent state first: config files, caches, lock files, serialized state. If clearing a state file restores behavior, prioritize state validation as the fix.
