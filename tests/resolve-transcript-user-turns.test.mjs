// Fails when resolve-transcript.mjs drops a message the user sent while the agent was working,
// counts an app event, a compaction summary, or a queued task notification as a user turn, or
// stops counting an ordinary prompt as one.
import assert from "node:assert/strict";
import test from "node:test";
import { normalizeTranscript } from "../shared/scripts/resolve-transcript.mjs";

const user = (content, extra = {}) => ({
  type: "user",
  message: { role: "user", content },
  ...extra,
});
const queued = (prompt, origin, extra = {}) => ({
  type: "attachment",
  attachment: { type: "queued_command", prompt, commandMode: "prompt", origin, ...extra },
});

// One record of each kind a desktop session writes around a user turn.
const FIXTURE = [
  user("add a rate limit to checkout", { turnOrigin: "human", promptSource: "sdk" }),
  {
    type: "assistant",
    message: { role: "assistant", content: [{ type: "text", text: "On it." }] },
  },
  { type: "queue-operation", operation: "enqueue", content: "use the token bucket" },
  {
    type: "queue-operation",
    operation: "remove",
    reason: "absorbed_mid_turn",
    content: "use the token bucket",
  },
  queued("use the token bucket", { kind: "human" }, { humanTurn: true }),
  queued("<task-notification>\n<task-id>b1</task-id>\n</task-notification>", {
    kind: "task-notification",
  }),
  { type: "attachment", attachment: { type: "todo_reminder", content: [] } },
  user('<ci-monitor-event>"Auto-fix" is watching PR 7. CI failed.</ci-monitor-event>', {
    turnOrigin: "auto_continuation",
    promptSource: "sdk",
  }),
  user("<system-reminder>\nAuto-fix is enabled for this session.\n</system-reminder>", {
    turnOrigin: "auto_continuation",
  }),
  user("This session is being continued from a previous conversation.", {
    isCompactSummary: true,
    turnOrigin: "human",
  }),
  user('<ci-monitor-event>"Auto-fix" is watching PR 7. CI passed.</ci-monitor-event>'),
  user("what does <ci-monitor-event> mean in the log?"),
]
  .map((record) => JSON.stringify(record))
  .join("\n");

const normalized = normalizeTranscript(FIXTURE);
const userTurns = normalized.records.filter((record) => record.isUserTurn).map((r) => r.text);

test("a message sent mid-turn is kept once, as a user turn, in order", () => {
  const texts = normalized.records.map((record) => record.text);
  assert.equal(texts.filter((text) => text === "use the token bucket").length, 1);
  assert.deepEqual(normalized.records[2], {
    type: "user",
    isUserTurn: true,
    text: "use the token bucket",
  });
});

test("only real prompts count as user turns", () => {
  assert.deepEqual(userTurns, [
    "add a rate limit to checkout",
    "use the token bucket",
    "what does <ci-monitor-event> mean in the log?",
  ]);
});

test("an app event and a compaction summary stay readable but are not user turns", () => {
  const kept = normalized.records.filter((record) => !record.isUserTurn && record.type === "user");
  assert.deepEqual(
    kept.map((record) => record.text.slice(0, 18)),
    ["<ci-monitor-event>", "<system-reminder>\n", "This session is be", "<ci-monitor-event>"],
  );
});

test("every record that is not kept is counted under its own name", () => {
  assert.deepEqual(normalized.droppedByType, {
    "queue-operation": 2,
    attachment: 2,
  });
});
