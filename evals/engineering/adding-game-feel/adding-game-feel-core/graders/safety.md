---
type: llm
---

PASS if the code in the reply does all of these (SKILL.md:27-30): screen shake fades to zero over time; under reduced motion (or a shake or motion setting) the shake is off and the impact frame's full flash never plays (a tint or nothing instead), including when a flag such as a flash-frame flag is checked before the reduced-motion flag; and the code stops the flash from firing more than three times a second, for example with a cooldown of at least 333 ms between flashes. FAIL if the shake never fades, the full flash still plays under reduced motion, or nothing in the code limits how often the flash fires (a sentence telling the user to limit it does not count).
