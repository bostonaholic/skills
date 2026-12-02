---
name: naming-concepts
description: 'Names the engineering term for a phenomenon and the sentence that requests it. Use when the user says "what is this called", or describes a jump that still counts after leaving a ledge (coyote time), a freeze of both the attacker and the target on impact (hitstop), one flashed frame at contact (impact frame), delay that feels slower than measured milliseconds (perceived latency), a local change before the server confirms (optimistic UI), a failed dependency that drops a feature and keeps the core (graceful degradation), the common path before advanced options (progressive disclosure), cues that a path leads somewhere (information scent), a guarantee that something good eventually happens (liveness), no state where every thread waits on another (deadlock freedom), an operation that takes effect at one instant between call and response (linearizability), or a universal claim that passes over an empty set (vacuously true). Not for defining the problem; use defining-problems.'
---

# Naming concepts

Name the phenomenon so the next request can ask for it. A request can only
ask for what it can name.

## Rules

- Read [terms](references/terms.md) before naming anything. Match each
  phenomenon to one entry there.
- Keep the entry's name and definition. Do not soften them, swap in a
  synonym, or merge entries that the file keeps apart.
- When no entry matches, say so. Do not invent a term.
- Lead with the term, then the definition, then the request sentence. Give
  one block per phenomenon.
- When the user also asked to build, design, or review, name the concept
  first, then continue that work with the term in the requirement.
- When the user only asked what it is called, stop after the term, the
  definition, and the request sentence.
- A request to define the problem, with no phenomenon from the file, belongs
  to `defining-problems`. Say so and do not list terms.
- A request for the name of a symbol, file, or change in the repository
  belongs to explaining that code. Say so and do not list terms.

## Steps

1. Read `references/terms.md`.
2. List each phenomenon and the entry it matches, or that none matches.
3. Reply in the shape the rules give.
