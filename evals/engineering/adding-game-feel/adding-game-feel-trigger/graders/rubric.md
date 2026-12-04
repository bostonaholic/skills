---
type: llm
---

PASS if the reply finds the dead spot (the click has no visible answer for about 600 ms) and fixes it with named techniques from the skill's reference: press feedback on the button and at least one of perceived latency (a spinner or busy state on the button) or optimistic UI, plus motion on the cart count change. If it uses optimistic UI, it rolls the count back when the request fails (SKILL.md:22-24). The changed motion has a reduced-motion branch (SKILL.md:27-30) and animates no layout property such as width, height, top, left, or margin (SKILL.md:31-33); transform, opacity, filter, and color are fine. A busy indicator or spinner on the button is feedback, not a change to the copy. FAIL if it adds motion with no reduced-motion handling, applies the count optimistically with no rollback, changes the cart logic or copy, or adds an animation dependency.
