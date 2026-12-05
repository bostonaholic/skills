# Feel techniques

Match each dead spot to one entry. The bold name and the definition after it
are exact: do not soften them or swap in a synonym. The values are defaults;
keep the project's own when it has them. Entries this file keeps apart stay
apart, even when one change uses both.

## Contents

- Response
- Motion
- Impact
- Forgiveness

## Response

Use when an input or a wait has no visible answer.

- **Press feedback.** A control changes the instant it is pressed (scale to
  about 0.96, darken, or depress), before any result arrives. Hover and focus
  states are separate from it and do not replace it.
- **Perceived latency.** How slow something feels versus measured ms;
  spinners, skeletons, and instant feedback shrink it. This is not the
  measured millisecond count, and it is not optimistic UI. Show nothing for
  waits under about 100 ms, a spinner or skeleton beyond that. Under
  reduced motion the spinner stops rotating: show a static busy state or
  text such as "Adding…" instead.
- **Optimistic UI.** Apply the change locally before the server confirms,
  then reconcile or roll back on failure. This is not a faster server, and
  it is not perceived latency.

## Motion

Use when a state change snaps: an element appears, disappears, moves, or
changes size in one frame.

- **Easing.** Speed that changes over the motion instead of staying constant.
  Ease out (fast start, slow end) for things entering or responding; ease in
  for things leaving. Linear easing only for continuous motion such as a
  spinner or a scrolling background.
- **Duration.** Interface motion runs 100 to 300 ms: small changes near
  100 ms, large or full-screen ones near 300 ms. Longer motion makes the
  interface feel slow, not alive.
- **Spatial continuity.** An element moves from where it came from to where
  it goes, so the user can follow it: a card expands from its tile, a removed
  item collapses its gap. This is not a fade in place.
- **Anticipation.** A short move opposite to the main action before it
  starts, such as a crouch before a jump or a pull back before a throw.
- **Follow-through.** Motion that overshoots the target and settles, or parts
  that keep moving after the body stops. A spring with light damping gives
  it. This is not anticipation, which comes before the action.
- **Squash and stretch.** An object deforms along its motion and keeps its
  volume: it stretches while moving fast and squashes on contact.
- **Stagger.** Items in a group start their motion a short offset apart
  (about 20 to 50 ms each), so the group reads as a sequence. Cap the total
  so the last item arrives within about 300 ms.
- **Idle motion.** Small looping motion on something waiting for input, such
  as a breathing scale on a character or a pulse on the next action. Use it
  on one thing per screen at most; it stops under reduced motion.

## Impact

Use when a hit, collision, or landing has no weight.

- **Hitstop.** Briefly freezing both attacker and target for a few frames on
  impact so the hit reads as heavy. This is not the flashed frame. Scale the
  freeze with the hit: about 2 frames for a light hit, up to about 10 for a
  heavy one.
- **Impact frame.** A single high-contrast frame (inverted/flashed) at the
  moment of contact to sell the hit. This is not the freeze. Under reduced
  motion or a flash setting, replace the flash with a low-contrast tint on
  the target only. Never flash more than three times a second: keep a
  cooldown of at least 333 ms between flashes, and a hit inside it gets
  hitstop but no flash. The flash lasts exactly one frame.
- **Screen shake.** Displacing the camera for a short time on a large impact,
  with strength that decays to zero. Drive it from a trauma value that hits
  add to and time drains, and offset by noise, not random jumps each frame.
  It obeys the game's screen-shake setting and reduced motion.
- **Particles.** Short-lived sprites emitted at the point of contact or
  landing that show direction and force: dust on landing, sparks on a hit.
- **Sound cue.** A short sound tied to the same frame as the visual event.
  Vary pitch slightly across repeats so a repeated action does not sound
  mechanical.

## Forgiveness

Use when correct input gets rejected because of a few frames of timing.

- **Coyote time.** A short grace window (a few frames) where a jump input
  still counts after the player leaves a ledge. This is not a jump pressed
  before landing.
- **Input buffering.** An input pressed a few frames before it becomes valid
  is held and fires as soon as it is valid, such as a jump pressed just
  before landing. This is not coyote time, which accepts input late.
