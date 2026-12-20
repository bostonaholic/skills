import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { CONSOLIDATION_THRESHOLD } from "../skills/banning-phrases/scripts/banned-phrases.mjs";

function fixture(t) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "phrase test ")));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const file = join(home, "list.md");
  const env = { ...process.env, HOME: home, BANNED_PHRASES_FILE: file };
  function run(expected, ...args) {
    const result = spawnSync(
      process.execPath,
      ["skills/banning-phrases/scripts/banned-phrases.mjs", ...args],
      { env, encoding: "utf8" },
    );
    assert.equal(result.status, expected, result.stderr);
    if (expected === 0)
      return args[0] === "path" ? result.stdout.trim() : JSON.parse(result.stdout);
  }
  return { home, file, env, ok: (...args) => run(0, ...args), fail: (...args) => run(2, ...args) };
}

test("bootstrap and dedupe literal phrases without rewriting", (t) => {
  const { file, ok, fail } = fixture(t);
  fail("validate");
  assert.equal(ok("add", '“It’s *a* "test".+”').added, true);
  const before = statSync(file);
  assert.equal(ok("add", "IT'S  a   “test”.+").added, false);
  assert.equal(statSync(file).ino, before.ino);
  assert.deepEqual(ok("list"), ['It’s *a* "test".+']);
  assert.equal(ok("validate").count, 1);
});

test("reject invalid input before creating a file", (t) => {
  const { file, fail } = fixture(t);
  for (const phrase of ["", "  ", "***", '""', "a\nb", "a\r", "a\u2028b", "```text"])
    fail("add", phrase);
  assert.equal(lstatSync(file, { throwIfNoEntry: false }), undefined);
});

test("default path follows dangling and live links and replaces source atomically", (t) => {
  const { home, env, ok } = fixture(t);
  env.BANNED_PHRASES_FILE = "";
  mkdirSync(join(home, ".agents"));
  const link = join(home, ".agents/banned-phrases.md");
  symlinkSync("../nested/list.md", link);
  const source = join(home, "nested/list.md");
  assert.equal(ok("path"), source);
  ok("add", "one");
  const before = statSync(source);
  ok("add", "two");
  assert.notEqual(statSync(source).ino, before.ino);
  assert.ok(lstatSync(link).isSymbolicLink());
  assert.deepEqual(ok("list"), ["one", "two"]);
});

test("respect an existing lock and never repair malformed files on add", (t) => {
  const { file, ok, fail } = fixture(t);
  ok("add", "one");
  const original = readFileSync(file, "utf8");
  mkdirSync(file + ".lock");
  fail("add", "two");
  assert.equal(readFileSync(file, "utf8"), original);
  rmSync(file + ".lock", { recursive: true });
  for (const broken of [
    "",
    original.trim(),
    original + "\n",
    original.replace("one", " "),
    original.replace("one", "one\nONE"),
    original.replace("```text", "```"),
    original.replace("## Exact", "### Broken\n\n## Exact"),
  ]) {
    writeFileSync(file, broken);
    for (const command of ["list", "status", "validate"]) fail(command);
    fail("add", "two");
    assert.equal(readFileSync(file, "utf8"), broken);
  }
});

test("count only exact phrases toward the consolidation threshold", (t) => {
  const { file, ok } = fixture(t);
  writeFileSync(
    file,
    '# Banned phrases\n\n## Consolidated patterns\n\n### State facts\n\n- Bad: "Obviously, yes."\n- Good: "Yes."\n\n## Exact phrases\n\n```text\n```\n',
  );
  assert.deepEqual(ok("list"), []);
  assert.equal(CONSOLIDATION_THRESHOLD, 8);
  for (let i = 1; i <= 9; i++) assert.equal(ok("add", String(i)).consolidate, i >= 8);
  assert.deepEqual(ok("status"), { path: file, count: 9, patterns: 1, consolidate: true });
});
