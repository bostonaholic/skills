<!-- Canonical file: shared/watch-loop.md at the repository root. Edit it there, then run npm run sync-shared. -->

# PR watch mechanics

Read a linked rule from this file's own directory when a step uses it. If a read fails, stop that step and report the exact path.

A consuming skill owns what each cycle _does_; this reference owns how the
loop is paced, bounded, and ended. A consumer binds only these
slots:

| Slot            | What the consumer supplies                                    |
| --------------- | ------------------------------------------------------------- |
| Poll command    | The command its own poll step runs.                           |
| Cycle-0 subject | What an already-satisfied condition at arm time means for it. |
| Handoff state   | The fields its handoff prints.                                |

## The loop is bounded, never infinite

- **Cycle 0 polls immediately** — the condition that already holds at arm
  time is handled at once, on the consumer's cycle-0 subject.
- Each later cycle is **one backgrounded Bash call** that sleeps the
  cycle's interval and then runs the consumer's poll command, on this
  schedule:

  | Cycles | Call                             | Bash `timeout` | Span        |
  | ------ | -------------------------------- | -------------- | ----------- |
  | 1-3    | `sleep 1740; <the poll command>` | default        | ~90 minutes |
  | 4-15   | `sleep 1800; <the poll command>` | `1860000` ms   | 6 hours     |
  | 16-39  | `sleep 3600; <the poll command>` | `3660000` ms   | 24 hours    |

  Run it with `run_in_background: true` and rely on the completion
  notification. Claude Code kills a background call at 1,800 seconds
  unless the call sets a longer `timeout`, and a killed call never polls,
  so every cycle after the third sets the `timeout` above.

- **Soft cap: 39 cycles** (~31.5 hours). At cycle 39, if nothing has
  stopped the loop already, end the interactive session — do not sleep
  again. Print a handoff: the consumer's handoff state and the exact
  command that re-arms the watch on the same PR (the skill's own command
  with the PR number). Re-arming happens only on explicit user request;
  the loop does not re-arm itself.
- The bound is the invariant, not the interval: 39 cycles on the schedule
  above. Where a harness offers no background execution, say so and chunk
  the wait into foreground sleeps sized under that harness's ceiling — the
  cycle count is what must hold.

## Long waits

Claude Code kills a foreground Bash call at 600 seconds; `timeout 1800`
still dies there with exit 143, and `sleep 590` only wastes a turn per
fragment. So any wait longer than about a minute runs as one
`run_in_background: true` call with the `sleep` inside it, and the harness
completion notification ends the wait. Never poll a background task's output
file with `sleep` loops.

## Stop conditions this reference owns

These stop conditions are loop mechanics rather than consumer actions, and
each is reported by name:

- **User interrupt** — the escape hatch. Pressing Esc or sending a message
  stops the loop between Bash calls at any time.
- **39-cycle soft cap** — print the handoff above and end the interactive
  loop.
- **3 consecutive poll failures** — stop and name the error.

A consumer adds its own terminal conditions and reports them the same way.
It never restates the ones above.

## Third-party definition

Each watch loop owns its own third-party stop; this section only defines the
term, and neither loop gains another mechanics-owned condition from it.

A **third login** is a comment author login on a thread that is neither
the viewer's login nor the login of the thread's earliest non-viewer
comment (the **original counterpart**). A `null` `author` counts as a
third-party login — a deleted account is still a login the loop cannot
name. The term applies only inside a thread marked `isResolved: false`,
because a resolved thread is not a live exchange.
