// Fails when update.mjs plans or runs a step for an install that is current or absent, adds a
// skill to a copy directory that lacked it, deletes or overwrites a copy without a backup,
// leaves a retired copy or lock entry in place, removes a skill another source installed,
// changes anything on a dry run or when the plan id differs, runs steps past a blocker or a
// failed step, runs the Claude Code or Codex commands out of order, or leaves a failure
// without a final `see` line. The release is a local bare repository read through file://, so
// its clone is shallow. The machine is a fake HOME, and the Claude Code, Codex, and npx CLIs are
// fake executables on PATH that log each call.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test, { after } from "node:test";
import { normalizeRemote } from "../skills/updating-bostonaholic-skills/scripts/update.mjs";

const SCRIPT = resolve("skills/updating-bostonaholic-skills/scripts/update.mjs");
const BASH = spawnSync("bash", ["-c", "command -v bash"], { encoding: "utf8" }).stdout.trim();
const GIT = spawnSync("bash", ["-c", "command -v git"], { encoding: "utf8" }).stdout.trim();
const CAT = spawnSync("bash", ["-c", "command -v cat"], { encoding: "utf8" }).stdout.trim();
const ZERO_ID = "0".repeat(40);
const GIT_ENV = {
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null",
  GIT_AUTHOR_NAME: "Test",
  GIT_AUTHOR_EMAIL: "test@example.com",
  GIT_COMMITTER_NAME: "Test",
  GIT_COMMITTER_EMAIL: "test@example.com",
};

function scratch(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "updating-bostonaholic-skills-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function write(path, text, mode) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  if (mode) chmodSync(path, mode);
}

function git(cwd, ...args) {
  const result = spawnSync(GIT, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ...GIT_ENV },
  });
  assert.equal(result.status, 0, `git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout.trim();
}

// The skills a release at `version` holds. `alpha` changes between 1.1.0 and 1.2.0.
function releaseFiles(version) {
  return {
    ".claude-plugin/plugin.json": JSON.stringify({
      name: "bostonaholic",
      version,
      skills: ["./skills/alpha", "./skills/beta"],
    }),
    "skills/alpha/SKILL.md": `alpha ${version}\n`,
    "skills/alpha/agents/openai.yaml": "interface: alpha\n",
    "skills/alpha/references/detail.md": `detail ${version}\n`,
    "skills/alpha/scripts/run.sh": "#!/bin/sh\n",
    "skills/beta/SKILL.md": "beta\n",
    "skills/beta/agents/openai.yaml": "interface: beta\n",
    "skills/deprecated/old/SKILL.md.disabled": "old\n",
  };
}

// A bare repository tagged v1.1.0 then v1.2.0 on main, plus a clone to commit from. Tests only
// read it (a clone or pull copies from it), so every test shares one.
let sharedRelease;
let sharedRoot;
after(() => {
  if (sharedRoot) rmSync(sharedRoot, { recursive: true, force: true });
});

function makeRelease() {
  sharedRelease ??= createRelease();
  return sharedRelease;
}

function createRelease() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "updating-bostonaholic-skills-release-")));
  sharedRoot = root;
  const work = join(root, "work");
  const bare = join(root, "release.git");
  mkdirSync(work);
  git(work, "init", "--quiet", "--initial-branch=main");
  for (const version of ["1.1.0", "1.2.0"]) {
    for (const [path, text] of Object.entries(releaseFiles(version))) {
      write(join(work, path), text, path.endsWith("run.sh") ? 0o755 : undefined);
    }
    git(work, "add", "-A");
    git(work, "commit", "--quiet", "-m", `release ${version}`);
    git(work, "tag", `v${version}`);
  }
  git(root, "init", "--quiet", "--bare", "--initial-branch=main", bare);
  git(work, "push", "--quiet", bare, "main", "--tags");
  return { bare, work, url: `file://${bare}` };
}

function writeExecutable(path, body) {
  write(path, `#!${BASH}\n${body}`, 0o755);
}

// A machine with a fake HOME. `tools` has a `git` wrapper, so a CLI is on PATH only when the
// test fakes it. A fake CLI logs its arguments to `log`, prints the listing file for
// `plugin list`, and fails with exit 7 and "boom" when its arguments contain FAKE_FAIL.
function makeMachine(t, release) {
  const root = scratch(t);
  const machine = {
    home: join(root, "home"),
    bin: join(root, "bin"),
    log: join(root, "calls.log"),
    release,
    clis: [],
  };
  mkdirSync(machine.home);
  writeExecutable(join(machine.bin, "git"), `exec ${GIT} "$@"\n`);
  writeFileSync(machine.log, "");
  return machine;
}

function fakeCli(machine, name, listing, { failList = false } = {}) {
  const listingFile = join(machine.home, `${name}-listing.json`);
  write(listingFile, JSON.stringify(listing));
  writeExecutable(
    join(machine.bin, name),
    `echo "${name} $*" >> "${machine.log}"
if [ "$1 $2" = "plugin list" ]; then
  ${failList ? 'echo "oops: listing broke" >&2; exit 1' : `${CAT} "${listingFile}"; exit 0`}
fi
case "$*" in *"$FAKE_FAIL"*) [ -n "$FAKE_FAIL" ] && { echo boom >&2; exit 7; } ;; esac
exit 0
`,
  );
}

function claudeListing(version, scope = "user") {
  return [{ id: "bostonaholic@skills", version, scope, enabled: true }];
}

function codexListing(version) {
  return {
    installed: [{ pluginId: "bostonaholic@skills", version, installed: true }],
    available: [{ pluginId: "bostonaholic@skills", installed: false }],
  };
}

function run(machine, args, env = {}) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], {
    encoding: "utf8",
    env: {
      PATH: machine.bin,
      HOME: machine.home,
      UPDATING_BOSTONAHOLIC_SKILLS_SOURCE: machine.release.url,
      ...GIT_ENV,
      ...env,
    },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function plan(machine) {
  const result = run(machine, ["plan"]);
  return { ...result, id: /^Plan id: ([0-9a-f]{40})$/m.exec(result.stdout)?.[1] };
}

// Calls to the fake CLIs, without the listing reads that plan and apply make.
function mutations(machine) {
  return readFileSync(machine.log, "utf8")
    .split("\n")
    .filter((line) => line && !line.includes("plugin list"));
}

function copyDirectory(machine, harness) {
  return {
    goose: join(machine.home, ".config/goose/skills"),
    opencode: join(machine.home, ".config/opencode/skills"),
    cursor: join(machine.home, ".cursor/skills"),
    "grok-bot": join(machine.home, "agent-data/workflows"),
  }[harness];
}

function backupRoot(machine) {
  const root = join(machine.home, ".local/share/updating-bostonaholic-skills/backups");
  if (!existsSync(root)) return undefined;
  return join(root, readdirSync(root)[0]);
}

// ---------------------------------------------------------------------------

test("plans nothing when every install is current, and apply runs nothing", (t) => {
  const machine = makeMachine(t, makeRelease());
  fakeCli(machine, "claude", claudeListing("1.2.0"));
  fakeCli(machine, "codex", codexListing("1.2.0"));
  const result = plan(machine);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Latest release: v1\.2\.0/);
  assert.match(result.stdout, /^Nothing to do\.$/m);
  assert.doesNotMatch(result.stdout, /Steps, in order/);
  const applied = run(machine, ["apply", result.id]);
  assert.equal(applied.status, 0);
  assert.deepEqual(mutations(machine), []);
});

test("an install ahead of the release counts as current", (t) => {
  const machine = makeMachine(t, makeRelease());
  fakeCli(machine, "claude", claudeListing("1.3.0"));
  assert.match(plan(machine).stdout, /^Nothing to do\.$/m);
});

test("plans and runs the Claude Code marketplace update before the plugin update", (t) => {
  const machine = makeMachine(t, makeRelease());
  fakeCli(machine, "claude", [...claudeListing("1.1.0"), ...claudeListing("1.0.0", "project")]);
  const result = plan(machine);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /1\. \[claude\] bostonaholic@skills 1\.1\.0 is behind v1\.2\.0/);
  assert.match(
    result.stdout,
    /\$ claude plugin marketplace update skills\n.*\$ claude plugin update bostonaholic@skills --scope user/s,
  );
  assert.match(result.stdout, /^left: claude: .* project scope/m);
  assert.deepEqual(mutations(machine), []);
  const applied = run(machine, ["apply", result.id]);
  assert.equal(applied.status, 0, applied.stderr);
  assert.match(applied.stdout, /\[1\/1\] \[claude\]/);
  assert.deepEqual(mutations(machine), [
    "claude plugin marketplace update skills",
    "claude plugin update bostonaholic@skills --scope user",
  ]);
});

test("plans and runs the Codex marketplace upgrade before adding the plugin", (t) => {
  const machine = makeMachine(t, makeRelease());
  fakeCli(machine, "codex", codexListing("1.1.0"));
  const result = plan(machine);
  assert.match(result.stdout, /\[codex\] bostonaholic@skills 1\.1\.0 is behind v1\.2\.0/);
  const applied = run(machine, ["apply", result.id]);
  assert.equal(applied.status, 0, applied.stderr);
  assert.deepEqual(mutations(machine), [
    "codex plugin marketplace upgrade skills",
    "codex plugin add bostonaholic@skills",
  ]);
});

test("replaces a differing copy, backs up the old one, and never adds a missing skill", (t) => {
  const machine = makeMachine(t, makeRelease());
  const directory = copyDirectory(machine, "opencode");
  write(join(directory, "alpha/SKILL.md"), "alpha stale\n");
  write(join(directory, "alpha/stray.md"), "stray\n");
  write(join(directory, "mine/SKILL.md"), "not in the collection\n");
  const result = plan(machine);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /\[opencode\] 1 of 2 collection copies .* differ from v1\.2\.0/);
  assert.equal(readFileSync(join(directory, "alpha/SKILL.md"), "utf8"), "alpha stale\n");
  const applied = run(machine, ["apply", result.id]);
  assert.equal(applied.status, 0, applied.stderr);
  assert.equal(readFileSync(join(directory, "alpha/SKILL.md"), "utf8"), "alpha 1.2.0\n");
  assert.equal(
    readFileSync(join(directory, "alpha/agents/openai.yaml"), "utf8"),
    "interface: alpha\n",
  );
  assert.ok(
    lstatSync(join(directory, "alpha/scripts/run.sh")).mode & 0o111,
    "script lost its exec bit",
  );
  assert.ok(!existsSync(join(directory, "alpha/stray.md")));
  assert.deepEqual(readdirSync(directory).sort(), ["alpha", "mine"]);
  const backups = backupRoot(machine);
  assert.equal(readFileSync(join(backups, "opencode/alpha/SKILL.md"), "utf8"), "alpha stale\n");
  assert.equal(readFileSync(join(backups, "opencode/alpha/stray.md"), "utf8"), "stray\n");
  assert.match(applied.stdout, new RegExp(`Backups: ${backups}`));
  assert.match(plan(machine).stdout, /^Nothing to do\.$/m);
});

test("a copy directory without a collection skill gets nothing", (t) => {
  const machine = makeMachine(t, makeRelease());
  write(join(copyDirectory(machine, "cursor"), "mine/SKILL.md"), "mine\n");
  const result = plan(machine);
  assert.match(result.stdout, /^Nothing to do\.$/m);
  assert.match(result.stdout, /Installs found: none/);
});

test("Grok Bot copies carry no agents/openai.yaml, and are compared without it", (t) => {
  const machine = makeMachine(t, makeRelease());
  const directory = copyDirectory(machine, "grok-bot");
  write(join(directory, "alpha/SKILL.md"), "alpha stale\n");
  write(join(directory, "beta/SKILL.md"), "beta\n");
  const result = plan(machine);
  assert.match(result.stdout, /\[grok-bot\] 1 of 2 collection copies/);
  const applied = run(machine, ["apply", result.id]);
  assert.equal(applied.status, 0, applied.stderr);
  assert.equal(
    readFileSync(join(directory, "alpha/references/detail.md"), "utf8"),
    "detail 1.2.0\n",
  );
  assert.ok(!existsSync(join(directory, "alpha/agents")), "a Grok Bot copy gained agents/");
  assert.match(plan(machine).stdout, /^Nothing to do\.$/m);
});

test("moves a retired copy to the backup, and leaves symlinks and copies without SKILL.md alone", (t) => {
  const machine = makeMachine(t, makeRelease());
  const directory = copyDirectory(machine, "cursor");
  write(join(directory, "alpha/SKILL.md"), "alpha stale\n");
  write(join(directory, "old/SKILL.md"), "retired\n");
  write(join(machine.home, "elsewhere/SKILL.md"), "linked\n");
  symlinkSync(join(machine.home, "elsewhere"), join(directory, "beta"));
  const result = plan(machine);
  assert.match(
    result.stdout,
    /\[cursor\] .*cursor\/skills holds skills retired from the collection/,
  );
  assert.match(result.stdout, /\$ move each to the backup directory: old$/m);
  assert.match(result.stdout, /^left: .*cursor\/skills\/beta: a symlink or file stands where/m);
  const applied = run(machine, ["apply", result.id]);
  assert.equal(applied.status, 0, applied.stderr);
  assert.ok(!existsSync(join(directory, "old")), "the retired copy is still installed");
  assert.equal(readFileSync(join(backupRoot(machine), "cursor/old/SKILL.md"), "utf8"), "retired\n");
  assert.ok(lstatSync(join(directory, "beta")).isSymbolicLink());
  assert.equal(readFileSync(join(directory, "alpha/SKILL.md"), "utf8"), "alpha 1.2.0\n");
  assert.match(plan(machine).stdout, /^Nothing to do\.$/m);
});

test("a retired name that is a symlink or lacks SKILL.md is reported, not moved", (t) => {
  const machine = makeMachine(t, makeRelease());
  const directory = copyDirectory(machine, "opencode");
  write(join(directory, "old/notes.md"), "mine\n");
  const result = plan(machine);
  assert.match(result.stdout, /^Nothing to do\.$/m);
  assert.match(
    result.stdout,
    /^left: .*opencode\/skills\/old: retired from the collection, but not a skill copy/m,
  );
  assert.equal(readFileSync(join(directory, "old/notes.md"), "utf8"), "mine\n");
});

// ---------------------------------------------------------------------------
// The skills CLI global lock

function writeLock(path, skills) {
  write(path, JSON.stringify({ version: 3, skills }));
}

function lockEntry(source) {
  return { source, sourceType: "github", skillPath: "SKILL.md" };
}

test("removes skills the lock installed from the collection that the release no longer ships", (t) => {
  const machine = makeMachine(t, makeRelease());
  fakeCli(machine, "npx", []);
  writeLock(join(machine.home, ".agents/.skill-lock.json"), {
    alpha: lockEntry("bostonaholic/skills"),
    gone: lockEntry("bostonaholic/skills"),
    "lock-only": lockEntry("bostonaholic/skills"),
    theirs: lockEntry("someone/else"),
  });
  write(join(machine.home, ".agents/skills/gone/SKILL.md"), "gone\n");
  const opencode = copyDirectory(machine, "opencode");
  write(join(opencode, "gone/SKILL.md"), "gone\n");
  write(join(opencode, "theirs/SKILL.md"), "theirs\n");
  const result = plan(machine);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Installs found: opencode, skills-cli/);
  assert.match(result.stdout, /1\. \[opencode\] .* holds skills retired from the collection/);
  assert.match(result.stdout, /2\. \[skills-cli\] .*\.skill-lock\.json lists skills retired/);
  assert.match(result.stdout, /\$ npx -y skills@\d+\.\d+\.\d+ remove -g -y gone lock-only$/m);
  assert.deepEqual(mutations(machine), []);
  const applied = run(machine, ["apply", result.id]);
  assert.equal(applied.status, 0, applied.stderr);
  assert.match(
    mutations(machine).join("\n"),
    /^npx -y skills@\d+\.\d+\.\d+ remove -g -y gone lock-only$/,
  );
  const backups = backupRoot(machine);
  assert.equal(readFileSync(join(backups, "opencode/gone/SKILL.md"), "utf8"), "gone\n");
  assert.equal(readFileSync(join(backups, "skills-cli/gone/SKILL.md"), "utf8"), "gone\n");
  assert.ok(!existsSync(join(opencode, "gone")));
  assert.equal(readFileSync(join(opencode, "theirs/SKILL.md"), "utf8"), "theirs\n");
});

test("reads the lock under XDG_STATE_HOME when it is set", (t) => {
  const machine = makeMachine(t, makeRelease());
  fakeCli(machine, "npx", []);
  const state = join(machine.home, "state");
  writeLock(join(state, "skills/.skill-lock.json"), { gone: lockEntry("bostonaholic/skills") });
  writeLock(join(machine.home, ".agents/.skill-lock.json"), {
    other: lockEntry("bostonaholic/skills"),
  });
  const result = run(machine, ["plan"], { XDG_STATE_HOME: state });
  assert.match(result.stdout, /remove -g -y gone$/m);
});

test("a lock with only current collection skills plans nothing", (t) => {
  const machine = makeMachine(t, makeRelease());
  writeLock(join(machine.home, ".agents/.skill-lock.json"), {
    alpha: lockEntry("bostonaholic/skills"),
  });
  const result = plan(machine);
  assert.match(result.stdout, /^Nothing to do\.$/m);
  assert.match(result.stdout, /Installs found: skills-cli/);
});

test("a lock with a retired skill blocks the plan when npx is not on PATH", (t) => {
  const machine = makeMachine(t, makeRelease());
  writeLock(join(machine.home, ".agents/.skill-lock.json"), {
    gone: lockEntry("bostonaholic/skills"),
  });
  write(join(machine.home, ".agents/skills/gone/SKILL.md"), "gone\n");
  const result = plan(machine);
  assert.equal(result.status, 4);
  assert.match(
    result.stdout,
    /skills-cli: .* lists retired skills \(gone\) but npx is not on PATH/,
  );
  assert.equal(run(machine, ["apply", result.id]).status, 4);
  assert.ok(existsSync(join(machine.home, ".agents/skills/gone/SKILL.md")));
  assert.equal(backupRoot(machine), undefined);
});

test("apply refuses a plan id that does not match and changes nothing", (t) => {
  const machine = makeMachine(t, makeRelease());
  fakeCli(machine, "claude", claudeListing("1.1.0"));
  const directory = copyDirectory(machine, "opencode");
  write(join(directory, "alpha/SKILL.md"), "alpha stale\n");
  const applied = run(machine, ["apply", ZERO_ID]);
  assert.equal(applied.status, 3);
  assert.match(applied.stderr, /the plan changed since it was confirmed/);
  assert.deepEqual(mutations(machine), []);
  assert.equal(readFileSync(join(directory, "alpha/SKILL.md"), "utf8"), "alpha stale\n");
  assert.equal(backupRoot(machine), undefined);
});

test("DRY_RUN=true prints the steps and changes nothing", (t) => {
  const machine = makeMachine(t, makeRelease());
  fakeCli(machine, "claude", claudeListing("1.1.0"));
  const directory = copyDirectory(machine, "opencode");
  write(join(directory, "alpha/SKILL.md"), "alpha stale\n");
  const { id } = plan(machine);
  const applied = run(machine, ["apply", id], { DRY_RUN: "true" });
  assert.equal(applied.status, 0, applied.stderr);
  assert.match(applied.stdout, /\[dry run\] claude plugin marketplace update skills/);
  assert.match(applied.stdout, /\[2\/2\] \[opencode\]/);
  assert.deepEqual(mutations(machine), []);
  assert.equal(readFileSync(join(directory, "alpha/SKILL.md"), "utf8"), "alpha stale\n");
  assert.equal(backupRoot(machine), undefined);
});

test("a failed step stops the run, passes the tool's stderr through, and names the steps not run", (t) => {
  const machine = makeMachine(t, makeRelease());
  fakeCli(machine, "claude", claudeListing("1.1.0"));
  fakeCli(machine, "codex", codexListing("1.1.0"));
  const { id } = plan(machine);
  const applied = run(machine, ["apply", id], { FAKE_FAIL: "plugin update" });
  assert.equal(applied.status, 1);
  assert.match(applied.stderr, /^boom$/m);
  assert.match(applied.stderr, /step 1 of 2 failed: \[claude\]/);
  assert.match(applied.stderr, /not run: \[codex\]/);
  assert.ok(applied.stderr.indexOf("boom") < applied.stderr.indexOf("step 1 of 2 failed"));
  assert.ok(!mutations(machine).some((call) => call.startsWith("codex")));
});

test("an install whose CLI is not on PATH blocks the plan", (t) => {
  const machine = makeMachine(t, makeRelease());
  write(
    join(machine.home, ".claude/plugins/installed_plugins.json"),
    JSON.stringify({ plugins: { "bostonaholic@skills": [{ scope: "user", version: "1.1.0" }] } }),
  );
  write(join(copyDirectory(machine, "opencode"), "alpha/SKILL.md"), "alpha stale\n");
  const result = plan(machine);
  assert.equal(result.status, 4);
  assert.match(result.stdout, /Blocked; nothing runs until each is resolved/);
  assert.match(
    result.stdout,
    /claude: bostonaholic@skills is installed but the claude CLI is not on PATH/,
  );
  const applied = run(machine, ["apply", result.id]);
  assert.equal(applied.status, 4);
  assert.equal(
    readFileSync(join(copyDirectory(machine, "opencode"), "alpha/SKILL.md"), "utf8"),
    "alpha stale\n",
  );
});

// ---------------------------------------------------------------------------
// Unreadable listings and missing CLIs

function claudeEvidence(machine) {
  write(
    join(machine.home, ".claude/plugins/installed_plugins.json"),
    JSON.stringify({ plugins: { "bostonaholic@skills": [{ scope: "user", version: "1.1.0" }] } }),
  );
}

function codexEvidence(machine) {
  write(
    join(machine.home, ".codex/config.toml"),
    '[plugins."bostonaholic@skills"]\nenabled = true\n',
  );
}

test("a Codex install without the codex CLI blocks the plan", (t) => {
  const machine = makeMachine(t, makeRelease());
  codexEvidence(machine);
  const result = plan(machine);
  assert.equal(result.status, 4);
  assert.match(
    result.stdout,
    /codex: bostonaholic@skills is installed but the codex CLI is not on PATH/,
  );
  const applied = run(machine, ["apply", result.id]);
  assert.equal(applied.status, 4);
});

test("a commented-out Codex plugin header is not an install", (t) => {
  const machine = makeMachine(t, makeRelease());
  write(
    join(machine.home, ".codex/config.toml"),
    '# [plugins."bostonaholic@skills"]\n  # [plugins."bostonaholic@skills"]\n',
  );
  const result = plan(machine);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /^Nothing to do\.$/m);
});

test("an indented Codex plugin header is an install", (t) => {
  const machine = makeMachine(t, makeRelease());
  write(join(machine.home, ".codex/config.toml"), '  [plugins."bostonaholic@skills"]\n');
  assert.equal(plan(machine).status, 4);
});

test("a missing CLI with no install on file is not a blocker", (t) => {
  const machine = makeMachine(t, makeRelease());
  assert.match(plan(machine).stdout, /^Nothing to do\.$/m);
});

for (const [harness, evidence, listing, other, otherListing] of [
  ["claude", claudeEvidence, claudeListing("1.1.0"), "codex", codexListing("1.1.0")],
  ["codex", codexEvidence, codexListing("1.1.0"), "claude", claudeListing("1.1.0")],
]) {
  test(`an unreadable ${harness} listing blocks the plan when its files show an install`, (t) => {
    const machine = makeMachine(t, makeRelease());
    fakeCli(machine, harness, listing, { failList: true });
    evidence(machine);
    const result = plan(machine);
    assert.equal(result.status, 4);
    assert.match(
      result.stdout,
      new RegExp(`${harness}: cannot read '${harness} plugin list --json': oops: listing broke`),
    );
  });

  test(`an unreadable ${harness} listing with no install on file is skipped and blocks nothing`, (t) => {
    const machine = makeMachine(t, makeRelease());
    fakeCli(machine, harness, listing, { failList: true });
    fakeCli(machine, other, otherListing);
    const result = plan(machine);
    assert.equal(result.status, 0);
    assert.match(
      result.stdout,
      new RegExp(`^left: ${harness}: skipped, no install found and cannot read`, "m"),
    );
    assert.match(
      result.stdout,
      new RegExp(`\\[${other}\\] bostonaholic@skills 1\\.1\\.0 is behind`),
    );
    assert.doesNotMatch(result.stdout, /Blocked/);
  });
}

// ---------------------------------------------------------------------------
// Cursor plugin clone

function cursorClone(machine, behind) {
  const clone = join(machine.home, ".cursor/plugins/local/bostonaholic");
  mkdirSync(dirname(clone), { recursive: true });
  git(machine.home, "clone", "--quiet", machine.release.url, clone);
  if (behind) git(clone, "reset", "--quiet", "--hard", "v1.1.0");
  return clone;
}

test("fast-forwards a clean Cursor plugin clone that is behind", (t) => {
  const machine = makeMachine(t, makeRelease());
  const clone = cursorClone(machine, true);
  const result = plan(machine);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /\[cursor-plugin\] .* is behind v1\.2\.0/);
  assert.match(result.stdout, /\$ git -C \S+ pull --ff-only/);
  const applied = run(machine, ["apply", result.id]);
  assert.equal(applied.status, 0, applied.stderr);
  assert.equal(
    git(clone, "rev-parse", "HEAD"),
    git(machine.release.work, "rev-parse", "v1.2.0^{commit}"),
  );
  assert.match(plan(machine).stdout, /^Nothing to do\.$/m);
});

test("a current Cursor plugin clone needs nothing", (t) => {
  const machine = makeMachine(t, makeRelease());
  cursorClone(machine, false);
  assert.match(plan(machine).stdout, /^Nothing to do\.$/m);
});

test("a current Cursor plugin clone is not blocked by an untracked file, a detached HEAD, or no upstream", (t) => {
  const machine = makeMachine(t, makeRelease());
  const clone = cursorClone(machine, false);
  write(join(clone, "scratch.txt"), "local work\n");
  git(clone, "branch", "--unset-upstream");
  git(clone, "checkout", "--quiet", "--detach");
  const result = plan(machine);
  assert.equal(result.status, 0, result.stdout);
  assert.match(result.stdout, /^Nothing to do\.$/m);
});

test("a dirty Cursor plugin clone blocks the plan with exit 4 and changes nothing", (t) => {
  const machine = makeMachine(t, makeRelease());
  fakeCli(machine, "claude", claudeListing("1.1.0"));
  const clone = cursorClone(machine, true);
  write(join(clone, "scratch.txt"), "local work\n");
  const result = plan(machine);
  assert.equal(result.status, 4);
  assert.match(result.stdout, /cursor-plugin: .*has uncommitted changes/);
  const applied = run(machine, ["apply", result.id]);
  assert.equal(applied.status, 4);
  assert.equal(
    git(clone, "rev-parse", "HEAD"),
    git(machine.release.work, "rev-parse", "v1.1.0^{commit}"),
  );
  assert.deepEqual(mutations(machine), [], "the blocked plan still ran the Claude Code step");
});

test("a diverged Cursor plugin clone blocks the plan", (t) => {
  const machine = makeMachine(t, makeRelease());
  const clone = cursorClone(machine, true);
  write(join(clone, "local.txt"), "committed locally\n");
  git(clone, "add", "-A");
  git(clone, "commit", "--quiet", "-m", "local");
  const result = plan(machine);
  assert.equal(result.status, 4);
  assert.match(result.stdout, /cannot fast-forward/);
});

function blockedBy(machine, pattern) {
  const result = plan(machine);
  assert.equal(result.status, 4, result.stdout);
  assert.match(result.stdout, pattern);
  const applied = run(machine, ["apply", result.id]);
  assert.equal(applied.status, 4);
}

test("a Cursor plugin directory that is not a git clone blocks the plan", (t) => {
  const machine = makeMachine(t, makeRelease());
  write(join(machine.home, ".cursor/plugins/local/bostonaholic/README.md"), "a copy\n");
  blockedBy(machine, /cursor-plugin: .*is not a git clone/);
});

test("a Cursor plugin clone of another origin blocks the plan", (t) => {
  const machine = makeMachine(t, makeRelease());
  const clone = cursorClone(machine, true);
  git(clone, "remote", "set-url", "origin", "https://github.com/someone/else.git");
  blockedBy(machine, /cursor-plugin: .*has origin https:\/\/github\.com\/someone\/else\.git/);
});

test("a Cursor plugin clone on a detached HEAD blocks the plan", (t) => {
  const machine = makeMachine(t, makeRelease());
  const clone = cursorClone(machine, true);
  git(clone, "checkout", "--quiet", "--detach", "v1.1.0");
  blockedBy(machine, /cursor-plugin: .*has a detached HEAD/);
});

test("a Cursor plugin clone whose branch has no upstream blocks the plan", (t) => {
  const machine = makeMachine(t, makeRelease());
  const clone = cursorClone(machine, true);
  git(clone, "branch", "--unset-upstream");
  blockedBy(machine, /cursor-plugin: .*has no upstream branch/);
});

test("ssh and https GitHub origins, with or without .git or a slash, name the same remote", () => {
  const forms = [
    "https://github.com/bostonaholic/skills.git",
    "https://github.com/bostonaholic/skills",
    "https://github.com/bostonaholic/skills/",
    "git@github.com:bostonaholic/skills.git",
    "ssh://git@github.com/bostonaholic/skills.git\n",
  ];
  for (const form of forms)
    assert.equal(normalizeRemote(form), "https://github.com/bostonaholic/skills", form);
  assert.notEqual(normalizeRemote("git@github.com:someone/skills.git"), normalizeRemote(forms[0]));
});

function gooseInstall(machine, version, metadata = {}) {
  const directory = join(machine.home, ".agents/plugins/bostonaholic");
  write(
    join(directory, ".goose-plugin/plugin.json"),
    JSON.stringify({ name: "bostonaholic", version }),
  );
  write(
    join(directory, ".goose-plugin-install.json"),
    JSON.stringify({
      source: machine.release.url,
      source_type: "git",
      auto_update: false,
      ...metadata,
    }),
  );
  return directory;
}

function gooseClone(machine, behind) {
  const clone = join(machine.home, ".agents/plugins/bostonaholic");
  mkdirSync(dirname(clone), { recursive: true });
  git(machine.home, "clone", "--quiet", machine.release.url, clone);
  if (behind) git(clone, "reset", "--quiet", "--hard", "v1.1.0");
  return clone;
}

test("plans and runs goose plugin update for a behind Goose plugin install", (t) => {
  const machine = makeMachine(t, makeRelease());
  gooseInstall(machine, "1.1.0");
  fakeCli(machine, "goose", []);
  const result = plan(machine);
  assert.equal(result.status, 0, result.stdout);
  assert.match(result.stdout, /Installs found: goose-plugin/);
  assert.match(result.stdout, /\[goose-plugin\] bostonaholic 1\.1\.0 is behind v1\.2\.0/);
  assert.match(result.stdout, /\$ goose plugin update bostonaholic$/m);
  const applied = run(machine, ["apply", result.id]);
  assert.equal(applied.status, 0, applied.stderr);
  assert.deepEqual(mutations(machine), ["goose plugin update bostonaholic"]);
});

test("a current Goose plugin install needs nothing even without the goose CLI", (t) => {
  const machine = makeMachine(t, makeRelease());
  gooseInstall(machine, "1.2.0");
  const result = plan(machine);
  assert.equal(result.status, 0, result.stdout);
  assert.match(result.stdout, /^Nothing to do\.$/m);
  assert.match(result.stdout, /Installs found: goose-plugin/);
});

test("a behind Goose plugin install without the goose CLI blocks the plan", (t) => {
  const machine = makeMachine(t, makeRelease());
  gooseInstall(machine, "1.1.0");
  blockedBy(machine, /goose-plugin: .*is behind v1\.2\.0 but the goose CLI is not on PATH/);
});

test("a Goose plugin install from another source or a non-git source blocks the plan", (t) => {
  const foreign = makeMachine(t, makeRelease());
  gooseInstall(foreign, "1.1.0", { source: "https://github.com/someone/else.git" });
  blockedBy(foreign, /goose-plugin: .*has source https:\/\/github\.com\/someone\/else\.git/);

  const local = makeMachine(t, makeRelease());
  gooseInstall(local, "1.1.0", { source_type: "local" });
  blockedBy(local, /goose-plugin: .*was installed from local, not a git repository/);
});

test("fast-forwards a clean manual Goose plugin clone and blocks a dirty one", (t) => {
  const machine = makeMachine(t, makeRelease());
  const clone = gooseClone(machine, true);
  const result = plan(machine);
  assert.equal(result.status, 0, result.stdout);
  assert.match(result.stdout, /\[goose-plugin\] .* is behind v1\.2\.0/);
  assert.match(result.stdout, /\$ git -C \S+ pull --ff-only/);
  const applied = run(machine, ["apply", result.id]);
  assert.equal(applied.status, 0, applied.stderr);
  assert.equal(
    git(clone, "rev-parse", "HEAD"),
    git(machine.release.work, "rev-parse", "v1.2.0^{commit}"),
  );
  assert.match(plan(machine).stdout, /^Nothing to do\.$/m);

  const dirty = makeMachine(t, makeRelease());
  const dirtyClone = gooseClone(dirty, true);
  write(join(dirtyClone, "scratch.txt"), "local work\n");
  blockedBy(dirty, /goose-plugin: .*has uncommitted changes/);
});

test("replaces differing Goose skill copies, respects XDG_CONFIG_HOME, and leaves symlinks alone", (t) => {
  const machine = makeMachine(t, makeRelease());
  const configHome = join(machine.home, "xdg-config");
  const directory = join(configHome, "goose/skills");
  write(join(directory, "alpha/SKILL.md"), "alpha stale\n");
  write(join(machine.home, "linked/SKILL.md"), "linked\n");
  symlinkSync(join(machine.home, "linked"), join(directory, "beta"));
  const planned = run(machine, ["plan"], { XDG_CONFIG_HOME: configHome });
  const id = /^Plan id: ([0-9a-f]{40})$/m.exec(planned.stdout)?.[1];
  assert.equal(planned.status, 0, planned.stdout);
  assert.match(planned.stdout, /Installs found: goose/);
  assert.match(planned.stdout, /\[goose\] 1 of 2 collection copies .* differ from v1\.2\.0/);
  assert.match(planned.stdout, /^left: .*goose\/skills\/beta: a symlink or file stands where/m);
  const applied = run(machine, ["apply", id], { XDG_CONFIG_HOME: configHome });
  assert.equal(applied.status, 0, applied.stderr);
  assert.equal(readFileSync(join(directory, "alpha/SKILL.md"), "utf8"), "alpha 1.2.0\n");
  assert.ok(lstatSync(join(directory, "beta")).isSymbolicLink());
  assert.equal(
    readFileSync(join(backupRoot(machine), "goose/alpha/SKILL.md"), "utf8"),
    "alpha stale\n",
  );
});

// ---------------------------------------------------------------------------

test("a usage error exits 2 with a final see line", (t) => {
  const machine = makeMachine(t, makeRelease());
  for (const args of [[], ["apply"], ["apply", "abc"], ["plan", "extra"]]) {
    const result = run(machine, args);
    assert.equal(result.status, 2, args.join(" "));
    assert.match(result.stderr, /usage: update\.mjs plan \| update\.mjs apply <plan-id>/);
  }
});

test("an unreadable release source fails with git's error and a see line", (t) => {
  const machine = makeMachine(t, makeRelease());
  const result = run(machine, ["plan"], {
    UPDATING_BOSTONAHOLIC_SKILLS_SOURCE: join(machine.home, "no-such-repository.git"),
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^fatal: /m);
  assert.match(result.stderr, /cannot list the release tags/);
});

// ---------------------------------------------------------------------------
// Release layouts and the release's own updater

const RELEASE_UPDATER = "skills/updating-bostonaholic-skills/scripts/update.mjs";

// A bare repository holding `files` at one tag, v1.2.0.
function customRelease(t, files) {
  const root = scratch(t);
  const work = join(root, "work");
  const bare = join(root, "release.git");
  mkdirSync(work);
  git(work, "init", "--quiet", "--initial-branch=main");
  for (const [path, text] of Object.entries(files)) write(join(work, path), text);
  git(work, "add", "-A");
  git(work, "commit", "--quiet", "-m", "release 1.2.0");
  git(work, "tag", "v1.2.0");
  git(root, "init", "--quiet", "--bare", "--initial-branch=main", bare);
  git(work, "push", "--quiet", bare, "main", "--tags");
  return { bare, work, url: `file://${bare}` };
}

// A release updater that reports how it ran and exits 4.
const FAKE_RELEASE_UPDATER = `process.stdout.write(\`release updater ran: \${process.argv.slice(2).join(" ")}\\n\`);
process.exitCode = 4;
`;

function manifest(skills) {
  return JSON.stringify({ name: "bostonaholic", version: "1.2.0", skills });
}

test("reads a release whose manifest nests skills under a category directory", (t) => {
  const machine = makeMachine(
    t,
    customRelease(t, {
      ".claude-plugin/plugin.json": manifest(["./skills/engineering/alpha"]),
      "skills/engineering/alpha/SKILL.md": "alpha 1.2.0\n",
    }),
  );
  write(join(copyDirectory(machine, "cursor"), "alpha/SKILL.md"), "alpha 1.1.0\n");
  const result = plan(machine);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /\[cursor\] 1 of 1 collection copies/);
  assert.match(result.stdout, /backup directory: alpha$/m);
});

test("hands the run to the release's own updater when it differs from this one", (t) => {
  const machine = makeMachine(
    t,
    customRelease(t, {
      ".claude-plugin/plugin.json": manifest(["./a/layout/this/script/cannot/read"]),
      [RELEASE_UPDATER]: FAKE_RELEASE_UPDATER,
    }),
  );
  const result = run(machine, ["apply", ZERO_ID], { TMPDIR: scratch(t) });
  assert.equal(result.status, 4, result.stderr);
  assert.match(result.stdout, new RegExp(`^release updater ran: apply ${ZERO_ID}$`, "m"));
});

test("an updater the release started does not hand the run off again", (t) => {
  const machine = makeMachine(
    t,
    customRelease(t, {
      ".claude-plugin/plugin.json": manifest(["./skills/alpha"]),
      "skills/alpha/SKILL.md": "alpha\n",
      [RELEASE_UPDATER]: FAKE_RELEASE_UPDATER,
    }),
  );
  const result = run(machine, ["plan"], { UPDATING_BOSTONAHOLIC_SKILLS_RELEASE_UPDATER: "true" });
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /release updater ran/);
  assert.match(result.stdout, /^Nothing to do\.$/m);
});

test("an updater identical to the release's runs the plan itself", (t) => {
  const machine = makeMachine(
    t,
    customRelease(t, {
      ".claude-plugin/plugin.json": manifest(["./skills/alpha"]),
      "skills/alpha/SKILL.md": "alpha\n",
      [RELEASE_UPDATER]: readFileSync(SCRIPT, "utf8"),
    }),
  );
  const result = plan(machine);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^Nothing to do\.$/m);
});
