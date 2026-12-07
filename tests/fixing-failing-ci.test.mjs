// Fails when fixing-failing-ci's failing-checks.mjs drops a failing check, counts a passing,
// skipped, or pending one as failing, or takes a job id from a link outside the PR's repository;
// when the shared ci-log.mjs stops keeping the last 200 lines or reaches gh with a bad job id;
// or when the shared ci-fix-preflight.mjs passes a binding condition that fails, lets a PR
// field reach a command line, or trusts a truncated file list.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

const FAILING_CHECKS = resolve("skills/engineering/fixing-failing-ci/scripts/failing-checks.mjs");
const CI_LOG = resolve("shared/scripts/ci-log.mjs");
const PREFLIGHT = resolve("shared/scripts/ci-fix-preflight.mjs");

const HOST = "ghe.example.invalid";
const PR_URL = `https://${HOST}/o/r/pull/7`;
const HEAD = "a".repeat(40);
const OTHER_HEAD = "b".repeat(40);

// A fake for each tool in `fakes`: it logs its argv and answers from the first rule whose
// `tool` matches and whose `prefix` starts its argv. A rule with `responses` answers its nth
// call with the nth response, repeating the last.
const FAKE_SOURCE = `
const fs = require("node:fs");
const path = require("node:path");
const dir = process.env.FAKE_DIR;
const tool = path.basename(process.argv[1]);
const args = process.argv.slice(2);
fs.appendFileSync(path.join(dir, "calls.jsonl"), JSON.stringify([tool, ...args]) + "\\n");
const rules = JSON.parse(fs.readFileSync(path.join(dir, "rules.json"), "utf8"));
const index = rules.findIndex((r) => r.tool === tool && r.prefix.every((p, i) => args[i] === p));
if (index < 0) {
  process.stderr.write("unexpected call: " + tool + " " + args.join(" ") + "\\n");
  process.exit(99);
}
const rule = rules[index];
const countPath = path.join(dir, "count-" + index);
const n = fs.existsSync(countPath) ? Number(fs.readFileSync(countPath, "utf8")) : 0;
fs.writeFileSync(countPath, String(n + 1));
const r = rule.responses ? rule.responses[Math.min(n, rule.responses.length - 1)] : rule;
process.stdout.write(r.stdout ?? "");
process.stderr.write(r.stderr ?? "");
process.exit(r.exitCode ?? 0);
`;

function scratch(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "fixing-failing-ci-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// Runs `command args` with PATH holding only the fakes.
function run(t, command, args, { rules = [], fakes = ["gh", "git"], dir } = {}) {
  const root = dir ?? scratch(t);
  const bin = join(root, "bin");
  const fakeDir = join(root, "fake");
  mkdirSync(bin, { recursive: true });
  rmSync(fakeDir, { recursive: true, force: true });
  mkdirSync(fakeDir);
  for (const name of fakes) {
    writeFileSync(join(bin, name), `#!${process.execPath}\n${FAKE_SOURCE}`);
    chmodSync(join(bin, name), 0o755);
  }
  writeFileSync(join(fakeDir, "rules.json"), JSON.stringify(rules));
  const result = spawnSync(command, args, {
    encoding: "utf8",
    cwd: root,
    env: { PATH: bin, FAKE_DIR: fakeDir, TMPDIR: root },
  });
  const callsPath = join(fakeDir, "calls.jsonl");
  const calls = existsSync(callsPath)
    ? readFileSync(callsPath, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line))
    : [];
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, calls, root };
}

// ---------- failing-checks.mjs ----------

const check = (workflow, name, bucket, link = "") => ({ workflow, name, bucket, link });
const jobLink = (job, repo = "o/r") => `https://${HOST}/${repo}/actions/runs/1/job/${job}`;

function failingRules({ checks = [], checksExit = 1, view = { headRefOid: HEAD } } = {}) {
  return [
    { tool: "gh", prefix: ["pr", "view"], stdout: JSON.stringify(view) },
    {
      tool: "gh",
      prefix: ["pr", "checks"],
      stdout: JSON.stringify(checks),
      exitCode: checksExit,
    },
  ];
}

const runFailing = (t, rules, args = [PR_URL], options = {}) =>
  run(t, process.execPath, [FAILING_CHECKS, ...args], { rules, fakes: ["gh"], ...options });

test("failing-checks.mjs lists each failing check with its job id, sorted", (t) => {
  const result = runFailing(
    t,
    failingRules({
      checks: [
        check("CI", "unit", "fail", jobLink(902)),
        check("CI", "lint", "fail", jobLink(901)),
        check("CI", "build", "pass", jobLink(900)),
        check("CI", "docs", "skipping"),
        check("CI", "e2e", "pending", jobLink(903)),
        check("Deploy", "preview", "cancel", jobLink(904)),
        check("", "codecov/patch", "fail", "https://codecov.example.invalid/x"),
        check("CI", "forked", "fail", jobLink(905, "other/r")),
      ],
    }),
  );
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    head: HEAD,
    failing: [
      { check: "codecov/patch", bucket: "fail", jobId: null },
      { check: "CI / forked", bucket: "fail", jobId: null },
      { check: "CI / lint", bucket: "fail", jobId: "901" },
      { check: "CI / unit", bucket: "fail", jobId: "902" },
      { check: "Deploy / preview", bucket: "cancel", jobId: null },
    ],
    pending: 1,
  });
  assert.ok(result.calls.every((call) => call.includes(`${HOST}/o/r`)));
});

test("failing-checks.mjs exits 1 when a gh read fails or prints no check list", (t) => {
  for (const [label, rules] of [
    ["view fails", [{ tool: "gh", prefix: ["pr", "view"], exitCode: 1, stderr: "HTTP 502" }]],
    ["bad head", failingRules({ view: { headRefOid: "abc" } })],
    [
      "no checks",
      [
        { tool: "gh", prefix: ["pr", "view"], stdout: JSON.stringify({ headRefOid: HEAD }) },
        { tool: "gh", prefix: ["pr", "checks"], exitCode: 1, stderr: "no checks reported" },
      ],
    ],
  ]) {
    const result = runFailing(t, rules);
    assert.equal(result.status, 1, label);
    assert.equal(result.stdout, "", label);
  }
});

test("failing-checks.mjs rejects bad arguments before calling gh", (t) => {
  for (const args of [[], ["https://x/o/r/pull/0"], ["42"], [PR_URL, "x"]]) {
    const result = runFailing(t, failingRules(), args);
    assert.equal(result.status, 2, args.join(" "));
    assert.deepEqual(result.calls, []);
  }
});

test("failing-checks.mjs exits 127 when gh is missing", (t) => {
  const result = runFailing(t, failingRules(), [PR_URL], { fakes: [] });
  assert.equal(result.status, 127);
});

// ---------- ci-log.mjs ----------

function runCiLog(t, args, rules = [], { fakes = ["gh"] } = {}) {
  const root = scratch(t);
  const out = join(root, "log.txt");
  const argv = args.map((arg) => (arg === "<out>" ? out : arg));
  const result = run(t, process.execPath, [CI_LOG, ...argv], { rules, fakes, dir: root });
  return { ...result, out: existsSync(out) ? readFileSync(out, "utf8") : null };
}

const LOG_ARGS = [HOST, "o/r", "901", "<out>"];

test("ci-log.mjs keeps the last 200 lines of the failed-step log", (t) => {
  const log = Array.from({ length: 250 }, (_, i) => `line ${i + 1}`).join("\n") + "\n";
  const result = runCiLog(t, LOG_ARGS, [{ tool: "gh", prefix: ["run", "view"], stdout: log }]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "");
  const lines = result.out.trimEnd().split("\n");
  assert.equal(lines.length, 200);
  assert.equal(lines[0], "line 51");
  assert.equal(lines.at(-1), "line 250");
  assert.deepEqual(result.calls, [
    ["gh", "run", "view", "--job", "901", "--repo", `${HOST}/o/r`, "--log-failed"],
  ]);
});

test("ci-log.mjs exits 3 on an empty log and 1 on a gh failure, leaving the file untouched", (t) => {
  const empty = runCiLog(t, LOG_ARGS, [{ tool: "gh", prefix: ["run", "view"], stdout: "" }]);
  assert.equal(empty.status, 3);
  assert.equal(empty.out, null);
  const failed = runCiLog(t, LOG_ARGS, [
    { tool: "gh", prefix: ["run", "view"], exitCode: 1, stderr: "HTTP 404" },
  ]);
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /HTTP 404/);
  assert.equal(failed.out, null);
});

test("ci-log.mjs rejects bad arguments before calling gh", (t) => {
  for (const args of [
    [HOST, "o/r", "901"],
    [HOST, "o/r", "9a1", "<out>"],
    [HOST, "o/r", "--log", "<out>"],
    [HOST, "o", "901", "<out>"],
    ["bad host", "o/r", "901", "<out>"],
  ]) {
    const result = runCiLog(t, args);
    assert.equal(result.status, 2, args.join(" "));
    assert.deepEqual(result.calls, []);
  }
});

test("ci-log.mjs exits 127 when gh is missing", (t) => {
  const result = runCiLog(t, LOG_ARGS, [], { fakes: [] });
  assert.equal(result.status, 127);
});

// ---------- ci-fix-preflight.mjs ----------

// Git and gh rules for a checkout bound to a fork PR, with `overrides` replacing named answers.
function preflightRules(overrides = {}) {
  const o = {
    head: HEAD,
    status: "",
    branch: { stdout: "feature\n" },
    view: {
      headRefOid: HEAD,
      headRefName: "feature",
      headRepository: { name: "fork-repo" },
      headRepositoryOwner: { login: "fork-owner" },
    },
    tracking: "origin\0refs/heads/feature\0origin\n",
    pushRefspec: { exitCode: 1 },
    mirror: { exitCode: 1 },
    pushDefault: { exitCode: 1 },
    pushUrls: `git@${HOST}:Fork-Owner/fork-repo.git\n`,
    files: [
      { filename: "src/b.js", status: "modified" },
      { filename: "src/a.js", status: "added" },
      { filename: "old.js", status: "removed" },
    ],
    filesResponse: null,
    secondView: null,
    ...overrides,
  };
  const view = { stdout: JSON.stringify(o.view) };
  return [
    { tool: "git", prefix: ["rev-parse", "HEAD"], stdout: `${o.head}\n` },
    { tool: "git", prefix: ["status", "--porcelain"], stdout: o.status },
    { tool: "git", prefix: ["symbolic-ref"], ...o.branch },
    { tool: "git", prefix: ["for-each-ref"], stdout: o.tracking },
    { tool: "git", prefix: ["config", "--get-all"], ...o.pushRefspec },
    { tool: "git", prefix: ["config", "--bool"], ...o.mirror },
    { tool: "git", prefix: ["config", "--get", "push.default"], ...o.pushDefault },
    { tool: "git", prefix: ["remote", "get-url"], stdout: o.pushUrls },
    {
      tool: "gh",
      prefix: ["pr", "view"],
      responses: [view, o.secondView ?? { stdout: JSON.stringify({ headRefOid: HEAD }) }],
    },
    {
      tool: "gh",
      prefix: ["api"],
      ...(o.filesResponse ?? {
        stdout: o.files.map((file) => JSON.stringify(file)).join("\n") + "\n",
      }),
    },
  ];
}

const runPreflight = (t, rules, args = [PR_URL, HEAD], options = {}) =>
  run(t, process.execPath, [PREFLIGHT, ...args], { rules, ...options });

test("a bound checkout gets the sorted editable set, and PR fields never reach a command", (t) => {
  const result = runPreflight(t, preflightRules());
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    binding: "ok",
    editable: ["src/a.js", "src/b.js"],
  });
  const flat = result.calls.flat().join(" ");
  assert.ok(!flat.includes("fork-owner") && !flat.includes("fork-repo"));
  assert.deepEqual(
    result.calls.filter((call) => call[0] === "gh").map((call) => call.slice(1, 3)),
    [
      ["pr", "view"],
      ["api", "--hostname"],
      ["pr", "view"],
    ],
  );
  assert.ok(result.calls.some((call) => call.includes(`repos/o/r/pulls/7/files`)));
});

test("each push URL form naming the head repository binds", (t) => {
  for (const url of [
    `https://${HOST}/fork-owner/fork-repo.git`,
    `https://token@${HOST}/FORK-OWNER/fork-repo`,
    `ssh://git@${HOST}:2222/fork-owner/fork-repo.git`,
    `${HOST}:fork-owner/fork-repo`,
  ]) {
    const result = runPreflight(t, preflightRules({ pushUrls: `${url}\n` }));
    assert.equal(JSON.parse(result.stdout).binding, "ok", url);
  }
});

test("push.default simple, upstream, or current binds", (t) => {
  for (const value of ["simple", "upstream", "current"]) {
    const result = runPreflight(t, preflightRules({ pushDefault: { stdout: `${value}\n` } }));
    assert.equal(JSON.parse(result.stdout).binding, "ok", value);
  }
});

test("each failed binding condition is named and no file list is read", (t) => {
  const cases = [
    ["head-mismatch", { head: OTHER_HEAD }],
    ["dirty-worktree", { status: " M a.js\n" }],
    ["detached-head", { branch: { exitCode: 1 } }],
    ["head-moved", { view: { headRefOid: OTHER_HEAD } }],
    ["branch-name", { branch: { stdout: "feature-2\n" } }],
    ["no-upstream", { tracking: "\0\0\n" }],
    ["upstream-ref", { tracking: "origin\0refs/heads/other\0origin\n" }],
    ["push-remote", { tracking: "origin\0refs/heads/feature\0fork\n" }],
    ["push-refspec", { pushRefspec: { stdout: "refs/heads/*:refs/heads/x/*\n" } }],
    ["mirror", { mirror: { stdout: "true\n" } }],
    ["push-default", { pushDefault: { stdout: "matching\n" } }],
    [
      "head-repository-missing",
      {
        view: {
          headRefOid: HEAD,
          headRefName: "feature",
          headRepository: null,
          headRepositoryOwner: { login: "fork-owner" },
        },
      },
    ],
    ["push-url-count", { pushUrls: `git@${HOST}:fork-owner/fork-repo.git\ngit@x:a/b.git\n` }],
    ["push-url", { pushUrls: `git@${HOST}:o/r.git\n` }],
    ["push-url", { pushUrls: `git@github.com:fork-owner/fork-repo.git\n` }],
    ["push-url", { pushUrls: `/srv/git/fork-repo.git\n` }],
  ];
  for (const [condition, overrides] of cases) {
    const result = runPreflight(t, preflightRules(overrides));
    assert.equal(result.status, 0, `${condition}: ${result.stderr}`);
    assert.deepEqual(JSON.parse(result.stdout), { binding: "fail", condition }, condition);
    assert.ok(!result.calls.some((call) => call[1] === "api"), `${condition}: no file list`);
  }
});

test("a head that moves across the file-list read fails the binding", (t) => {
  const result = runPreflight(
    t,
    preflightRules({ secondView: { stdout: JSON.stringify({ headRefOid: OTHER_HEAD }) } }),
  );
  assert.deepEqual(JSON.parse(result.stdout), { binding: "fail", condition: "head-moved" });
});

test("an unreadable, unparseable, or capped file list exits 1 with no verdict", (t) => {
  const capped = Array.from({ length: 3000 }, (_, i) => ({ filename: `f${i}`, status: "added" }));
  for (const [label, overrides] of [
    ["gh fails", { filesResponse: { exitCode: 1, stderr: "HTTP 500" } }],
    ["unparseable", { filesResponse: { stdout: "not json\n" } }],
    ["missing field", { filesResponse: { stdout: '{"filename":"a"}\n' } }],
    ["3000 entries", { files: capped }],
  ]) {
    const result = runPreflight(t, preflightRules(overrides));
    assert.equal(result.status, 1, label);
    assert.equal(result.stdout, "", label);
    assert.match(result.stderr, /ci-fix-preflight\.mjs: /, label);
  }
});

test("ci-fix-preflight.mjs shows git's own error when symbolic-ref fails", (t) => {
  const result = runPreflight(
    t,
    preflightRules({ branch: { exitCode: 128, stderr: "fatal: symbolic-ref sentinel\n" } }),
  );
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(
    result.stderr,
    /^fatal: symbolic-ref sentinel\nci-fix-preflight\.mjs: git symbolic-ref exited 128\n/,
  );
});

test("ci-fix-preflight.mjs rejects bad arguments before running anything", (t) => {
  for (const args of [
    [PR_URL],
    [PR_URL, "abc"],
    ["https://x/o/r/pull/0", HEAD],
    [PR_URL, HEAD, "x"],
  ]) {
    const result = runPreflight(t, preflightRules(), args);
    assert.equal(result.status, 2, args.join(" "));
    assert.deepEqual(result.calls, []);
  }
});

test("ci-fix-preflight.mjs exits 127 when git is missing", (t) => {
  const result = runPreflight(t, preflightRules(), [PR_URL, HEAD], { fakes: ["gh"] });
  assert.equal(result.status, 127);
  assert.match(result.stderr, /git is not on PATH/);
});
