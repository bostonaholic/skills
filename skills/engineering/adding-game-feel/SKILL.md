---
name: adding-game-feel
description: 'Adds motion and interaction feedback to a game or interface so it feels alive: immediate response to input, easing, anticipation, follow-through, impact, and forgiving input, named by term and checked in a browser. Use when the user says "make this feel more alive", or asks to make a game or UI feel juicier, snappier, more responsive, or less static. Not for naming a term only; use naming-concepts. Not for comparing designs; use prototyping-ui.'
---

# Adding game feel

Something feels alive when every input gets an answer at once and every
change moves the way a physical thing would. Find where the subject goes
dead, then add the named technique that fixes each spot.

## Rules

- Read [feel techniques](references/feel-techniques.md) before choosing.
  Name each change by its bold term there and keep the definition exact.
  Do not invent a term; describe the motion plainly when none fits.
- Every motion carries information: that input landed, where a thing came
  from or went, that something is loading, or how hard a hit was. Cut
  motion that carries none.
- Fix the dead spots before adding flourish. A press with no response
  matters more than an idle animation.
- Change feel, not behavior. Game rules, data, and copy stay as they were.
  Optimistic UI is the exception: it changes data flow, so it ships only
  with a rollback on failure.
- Reuse what the project has: its animation library, easing tokens,
  durations, game loop, and audio system. Add no dependency without asking.
- Respect `prefers-reduced-motion` (or the game's motion or screen-shake
  setting). Under it, keep the feedback and drop travel, shake, parallax,
  looping idle motion, and impact-frame flashes. Never drop information
  that a state changed. Never flash more than three times a second.
- Stay smooth. In a browser, animate `transform` and `opacity`, not layout
  properties. In a game, tie motion to delta time, not frame count, except
  hitstop and impact frames, which count frames on purpose.

## Steps

1. Read the subject: the screen, component, or game loop the user named,
   and the code that handles its input, state changes, loading, and hits.
2. List the interactions in a table: the trigger (press, hover, arrival,
   removal, wait, hit, jump, landing), what the user sees now, and the dead
   spot, if any. A dead spot is an input with no visible answer within
   100 ms, a state change that snaps, or a wait with nothing moving.
3. Pick techniques from the reference. Every technique the user asked for
   or that fixes a problem they named goes in, whatever the count. Add at
   most five more of your own, ranked by how often the user hits that
   interaction, and say which you left for later.
4. Implement them. Put shared durations and easings in one place: the
   project's tokens, or constants beside the code when it has none.
5. Check empirically. When a browser tool is available, open the page,
   trigger every changed interaction with the mouse and the keyboard,
   repeat with reduced motion emulated, and read the console. For a game,
   run it and trigger each change. Otherwise reread each change for a
   missing reduced-motion branch, a layout property in an animation, and
   frame-count timing. Reread every flash for these: it lasts one frame,
   it never plays under reduced motion, and a cooldown of at least 333 ms
   in code keeps it to three a second. Fix what fails and check again.
6. Report, adapting the wording: a table with one row per technique (the
   interaction, the term spelled exactly as the reference's bold name,
   such as input buffering and never jump buffering, what it now does, and
   the duration or frame count), how to try it, and the techniques left
   for a later pass.
