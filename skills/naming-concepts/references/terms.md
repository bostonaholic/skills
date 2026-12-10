# Terms

Match each phenomenon to one entry. The bold name and the definition that
follows it are exact: do not soften them or swap in a synonym. The request
sentence is a default to adapt by naming the user's subject. Keep every
requirement it states.

Entries this file keeps apart stay apart, even when one sentence describes
both.

## Game feel

- **Coyote time.** A short grace window (a few frames) where a jump input
  still counts after the player leaves a ledge. This is not a jump pressed
  before landing.
  Request: "Add coyote time: a jump input a few frames after leaving a ledge
  still counts."
- **Hitstop.** Briefly freezing both attacker and target for a few frames on
  impact so the hit reads as heavy. This is not the flashed frame.
  Request: "Add hitstop: freeze the attacker and the target for a few frames
  on impact so the hit reads as heavy."
- **Impact frame.** A single high-contrast frame (inverted/flashed) at the
  moment of contact to sell the hit. This is not the freeze.
  Request: "Add an impact frame: one inverted or flashed frame at the moment
  of contact."

## Interface

- **Perceived latency.** How slow something feels versus measured ms;
  spinners, skeletons, and instant feedback shrink it. This is not the
  measured millisecond count, and it is not optimistic UI.
  Request: "Cut perceived latency: show a spinner, a skeleton, or the result
  immediately so the wait feels shorter than the measured milliseconds."
- **Optimistic UI.** Apply the change locally before the server confirms,
  then reconcile or roll back on failure. This is not a faster server, and
  it is not perceived latency.
  Request: "Use optimistic UI: apply the change locally, then reconcile or
  roll back when the server responds."
- **Graceful degradation.** When a dependency fails, lose features but keep
  the core working. This is not a hard failure of the core task, and it is
  not progressive disclosure.
  Request: "Degrade gracefully: if this dependency fails, drop the feature
  that needs it and keep the core working."
- **Progressive disclosure.** Show the common path first; reveal advanced
  options only on demand. This is not hiding the common path.
  Request: "Use progressive disclosure: show the common path first and reveal
  advanced options only on demand."
- **Information scent.** Cues (labels, previews) telling users a path leads
  where they want to go. The cue is not the destination.
  Request: "Strengthen information scent: label and preview each path so
  people can tell where it leads before they take it."

## Concurrency

- **Liveness.** A guarantee that something good eventually happens (e.g.
  every request eventually gets a response). This is not deadlock freedom: a
  system can always have some thread able to move and still never finish one
  request.
  Request: "Require liveness: every request eventually gets a response."
- **Deadlock freedom.** No reachable state where every thread waits on
  another; the system can always make progress. A state with no successor
  because the work is finished is not a deadlock: no thread is waiting on
  another.
  Request: "Require deadlock freedom: no reachable state where every thread
  waits on another."
- **Linearizability.** Every operation appears to take effect atomically at a
  single instant between its invocation and response, so the system behaves
  like one copy. Some order existing somewhere is not enough: the instant
  sits between that operation's invocation and its response.
  Request: "Require linearizability: each operation appears to take effect
  atomically at a single instant between its invocation and response."

## Tests and claims

- **Vacuously true.** A universal claim over an empty set is true (for all x
  in the empty set, P(x)), e.g. an empty test suite 'passing'. This is not a
  suite that failed to run. The claim is true because there was nothing to
  check, so the pass is not evidence.
  Request: "Do not treat this pass as evidence: the claim is vacuously true
  because the set it quantifies over is empty."
