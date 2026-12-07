// Fails when the mechanizing-instruction-rules inventory picks the wrong kind for a file or counts
// a symlinked instruction file twice; when blind.mjs leaves a run name, a --strip term, or a git
// object ID in a judge's copy, or writes the key where the judge reads; or when scorecard.mjs
// keeps a larger text set whose median misses the margin, drops one that meets it, scores a pair
// with a leaked run, accepts a run count other than the pre-registered replicates, or compares
// condition sets that are not nested.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

import {
  classify,
  collect,
} from "../skills/incubating/mechanizing-instruction-rules/scripts/inventory.mjs";
import { blind } from "../skills/incubating/mechanizing-instruction-rules/scripts/blind.mjs";
import { score } from "../skills/incubating/mechanizing-instruction-rules/scripts/scorecard.mjs";

function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), "mechanizing-instruction-rules-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function write(root, path, text) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

test("inventory picks a kind for each agent-facing file and skips other files", () => {
  const kinds = Object.fromEntries(
    classify([
      "AGENTS.md",
      "pkg/CLAUDE.md",
      ".cursor/rules/style.mdc",
      "skills/a/SKILL.md",
      "skills/a/references/deep/x.md",
      "docs/architecture.md",
      "src/index.js",
    ]).map((f) => [f.path, f.kind]),
  );
  assert.deepEqual(kinds, {
    "AGENTS.md": "instruction",
    "pkg/CLAUDE.md": "instruction",
    ".cursor/rules/style.mdc": "rule",
    "skills/a/SKILL.md": "skill",
    "skills/a/references/deep/x.md": "skill",
    "docs/architecture.md": "doc",
  });
});

test("inventory counts a symlinked instruction file as zero bytes", (t) => {
  const repo = scratch(t);
  write(repo, "AGENTS.md", "12345");
  symlinkSync("AGENTS.md", join(repo, "CLAUDE.md"));
  const git = (...args) => execFileSync("git", args, { cwd: repo, stdio: "ignore" });
  git("init", "-q");
  git("add", ".");
  git(
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@t",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-qm",
    "x",
  );
  const result = collect(repo);
  assert.equal(result.totals.instruction, 5);
  assert.deepEqual(
    result.files.find((f) => f.path === "CLAUDE.md"),
    { path: "CLAUDE.md", kind: "instruction", bytes: 0, linkTo: "AGENTS.md" },
  );
});

test("blind removes run names, strip terms, and object IDs, and keeps the key apart", (t) => {
  const dir = scratch(t);
  write(
    dir,
    "runs/A-1/diff.patch",
    "index 1234567..89abcde 100644\nA-1 on ablate-full at 0123456789abcdef\nA real change\n",
  );
  write(dir, "runs/C-2/diff.patch", "C-2\n");
  const ids = ["one", "two"];
  const key = blind(join(dir, "runs"), join(dir, "out"), ["ablate-full"], () => ids.shift());
  assert.deepEqual(key, { one: "A-1", two: "C-2" });
  assert.deepEqual(readdirSync(join(dir, "out/runs")).sort(), ["one", "two"]);
  assert.equal(
    readFileSync(join(dir, "out/runs/one/diff.patch"), "utf8"),
    "<redacted> on <redacted> at <sha>\nA real change\n",
  );
});

test("blind refuses a run directory not named <condition>-<replicate>", (t) => {
  const dir = scratch(t);
  write(dir, "runs/full-1/diff.patch", "x");
  assert.throws(() => blind(join(dir, "runs"), join(dir, "out"), []), /full-1/);
});

function study({ scores, opened = {}, cFiles = ["AGENTS.md"] }) {
  const prereg = {
    margin: 2,
    replicates: 2,
    conditions: {
      A: { bytes: 300, files: ["AGENTS.md", "skills/x/SKILL.md", "docs/arch.md"] },
      B: { bytes: 200, files: ["AGENTS.md", "docs/arch.md"] },
      C: { bytes: 100, files: cFiles },
    },
  };
  const key = {};
  for (const run of Object.keys(scores)) key[`id-${run}`] = run;
  return score({
    prereg,
    key,
    scores: Object.fromEntries(Object.entries(scores).map(([run, s]) => [`id-${run}`, s])),
    opened: Object.fromEntries(Object.keys(scores).map((run) => [run, opened[run] ?? []])),
  });
}

test("scorecard keeps a larger set only when its median beats the smaller by the margin", () => {
  const card = study({ scores: { "A-1": 9, "A-2": 9, "B-1": 7, "B-2": 7, "C-1": 6, "C-2": 6 } });
  assert.deepEqual(
    card.pairs.map((p) => [p.larger, p.smaller, p.verdict, p.extra]),
    [
      ["A", "B", "keep", ["skills/x/SKILL.md"]],
      ["B", "C", "drop", ["docs/arch.md"]],
    ],
  );
});

test("scorecard marks a pair invalid when a run leaked, and lists never-opened files", () => {
  const card = study({
    scores: { "A-1": 9, "A-2": 9, "B-1": 1, "B-2": 1, "C-1": 1, "C-2": 1 },
    opened: { "A-1": ["AGENTS.md"], "C-1": ["/home/u/.claude/skills/x/SKILL.md"] },
  });
  assert.deepEqual(
    card.pairs.map((p) => p.verdict),
    ["keep", "invalid"],
  );
  assert.deepEqual(
    card.leaks.map((l) => l.run),
    ["C-1"],
  );
  assert.deepEqual(card.neverOpened, ["docs/arch.md", "skills/x/SKILL.md"]);
});

test("scorecard refuses a condition whose run count differs from replicates", () => {
  assert.throws(
    () => study({ scores: { "A-1": 9, "A-2": 9, "B-1": 7, "C-1": 6, "C-2": 6 } }),
    /condition B has 1 runs/,
  );
});

test("scorecard refuses a smaller condition that is not nested in the next larger one", () => {
  assert.throws(
    () =>
      study({
        scores: { "A-1": 9, "A-2": 9, "B-1": 7, "B-2": 7, "C-1": 6, "C-2": 6 },
        cFiles: ["AGENTS.md", "skills/x/SKILL.md"],
      }),
    /condition C is not nested in B/,
  );
});
