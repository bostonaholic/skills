// Fails when reflecting's check-written.mjs reports approved text missing because the write
// re-wrapped or indented it, reports absent text as present, exits 0 with any text missing, or
// accepts a call with no text file or an unreadable file.
import assert from "node:assert/strict";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { holdsText } from "../skills/reflecting/scripts/check-written.mjs";

const SCRIPT = resolve("skills/reflecting/scripts/check-written.mjs");
const APPROVED =
  "A wait or hold note records what was true when it was written. Report the note and ask whether it still holds.";

function scratch(t, files) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "check-written-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

const run = (args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });

test("holdsText finds text the write re-wrapped and indented under a list item", () => {
  const file =
    "## Branches\n\n- A wait or hold note records what was true when it was\n  written. Report the note and ask whether\n  it still holds.\n";
  assert.equal(holdsText(file, APPROVED), true);
});

test("holdsText does not find text whose words differ", () => {
  assert.equal(holdsText("- A hold note records what was true.\n", APPROVED), false);
});

test("holdsText does not count empty approved text as present", () => {
  assert.equal(holdsText("anything\n", " \n"), false);
});

test("check-written.mjs prints one line per text file and exits 0 when all are present", (t) => {
  const dir = scratch(t, {
    "AGENTS.md": `# Rules\n\n- A wait or hold note records what was true\n  when it was written. Report the note and ask whether it still holds.\n- Signed commits only.\n`,
    "item-1.txt": `${APPROVED}\n`,
    "item-2.txt": "Signed commits only.\n",
  });
  const result = run([join(dir, "AGENTS.md"), join(dir, "item-1.txt"), join(dir, "item-2.txt")]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    result.stdout,
    `present: ${join(dir, "item-1.txt")}\npresent: ${join(dir, "item-2.txt")}\n`,
  );
});

test("check-written.mjs names the missing text file and exits 3", (t) => {
  const dir = scratch(t, {
    "AGENTS.md": "# Rules\n\n- Signed commits only.\n",
    "item-1.txt": `${APPROVED}\n`,
    "item-2.txt": "Signed commits only.\n",
  });
  const result = run([join(dir, "AGENTS.md"), join(dir, "item-1.txt"), join(dir, "item-2.txt")]);
  assert.equal(result.status, 3);
  assert.equal(
    result.stdout,
    `missing: ${join(dir, "item-1.txt")}\npresent: ${join(dir, "item-2.txt")}\n`,
  );
});

test("check-written.mjs exits 1 with usage when no text file is given", (t) => {
  const dir = scratch(t, { "AGENTS.md": "x\n" });
  const result = run([join(dir, "AGENTS.md")]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^usage: /);
  assert.equal(result.stdout, "");
});

test("check-written.mjs exits 1 and names a file it cannot read", (t) => {
  const dir = scratch(t, { "AGENTS.md": "x\n" });
  const result = run([join(dir, "AGENTS.md"), join(dir, "absent.txt")]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /absent\.txt/);
  assert.equal(result.stdout, "");
});
