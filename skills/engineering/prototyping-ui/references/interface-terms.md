# Interface terms

Read this when a variant waits on something, keeps working through a
dependency failure, or hides a path. Use the bold name. The definition after
it is exact. In the comparison table, say whether the variant serves or
breaks that term. Name none of them when the task has no wait, no dependency
failure, and no hidden path.

- **Perceived latency.** How slow something feels versus measured ms;
  spinners, skeletons, and instant feedback shrink it. A skeleton during a
  load serves it. A blank screen until the response breaks it.
- **Optimistic UI.** Apply the change locally before the server confirms,
  then reconcile or roll back on failure. A control that waits on the
  response before showing the change breaks it.
- **Graceful degradation.** When a dependency fails, lose features but keep
  the core working. An error that blocks the core task breaks it.
- **Progressive disclosure.** Show the common path first; reveal advanced
  options only on demand. A first screen of every setting breaks it.
- **Information scent.** Cues (labels, previews) telling users a path leads
  where they want to go. An unlabeled icon breaks it.
