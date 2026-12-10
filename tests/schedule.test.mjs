import assert from "node:assert/strict";
import test from "node:test";
import { CADENCES, ScheduleError, renderWorkflow, scheduleSkills } from "../scripts/schedule.mjs";

const SKILLS = [
  { name: "alpha", frequencies: ["daily"] },
  { name: "beta", frequencies: ["per-feature", "monthly"] },
  { name: "gamma", frequencies: ["per-pr"] },
  { name: "delta", frequencies: ["weekly"] },
  { name: "epsilon", frequencies: ["weekly", "monthly"] },
];

test("groups each calendar skill under every cadence it names and drops the rest", () => {
  assert.deepEqual(scheduleSkills(SKILLS), {
    daily: ["alpha"],
    weekly: ["delta", "epsilon"],
    monthly: ["beta", "epsilon"],
  });
});

test("--skip removes a skill from every cadence", () => {
  assert.deepEqual(scheduleSkills(SKILLS, ["epsilon", "alpha"]), {
    daily: [],
    weekly: ["delta"],
    monthly: ["beta"],
  });
});

test("--skip with a name that is not a skill fails", () => {
  assert.throws(() => scheduleSkills(SKILLS, ["alpah"]), ScheduleError);
});

test("the workflow drops the cron and the job of a cadence with no skills", () => {
  const workflow = renderWorkflow({ daily: [], weekly: ["delta"], monthly: [] });
  assert.ok(workflow.includes(`- cron: "${CADENCES.weekly}"`));
  assert.ok(!workflow.includes(`- cron: "${CADENCES.daily}"`));
  assert.ok(!workflow.includes(`- cron: "${CADENCES.monthly}"`));
  assert.match(workflow, /^ {2}weekly:$/m);
  assert.doesNotMatch(workflow, /^ {2}(daily|monthly):$/m);
  assert.match(workflow, /^ {8}skill: \[delta\]$/m);
});

test("with no calendar skills there is no workflow", () => {
  assert.throws(() => renderWorkflow({ daily: [], weekly: [], monthly: [] }), ScheduleError);
});
