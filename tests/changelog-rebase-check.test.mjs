// Fails when changelog-rebase-check.mjs passes a rebased branch whose CHANGELOG.md released
// sections differ from the base's (bullets a clean rebase moved under a new release heading, or
// a duplicated release section), or fails a branch whose new bullets sit under [Unreleased] or
// in a release section it prepared above the base's releases.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

const SCRIPT = resolve("shared/scripts/changelog-rebase-check.mjs");

function scratch(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "changelog-rebase-check-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function git(dir, ...args) {
  return execFileSync("git", args, {
    cwd: dir,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "Test",
      GIT_AUTHOR_EMAIL: "test@example.com",
      GIT_COMMITTER_NAME: "Test",
      GIT_COMMITTER_EMAIL: "test@example.com",
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CONFIG_NOSYSTEM: "1",
    },
  });
}

function commitChangelog(dir, text, message) {
  writeFileSync(join(dir, "CHANGELOG.md"), text);
  git(dir, "add", "CHANGELOG.md");
  git(dir, "commit", "-q", "-m", message);
}

function run(dir, ...args) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: dir, encoding: "utf8" });
  let report = null;
  try {
    report = JSON.parse(result.stdout);
  } catch {}
  return { ...result, report };
}

const FOOTER = `[Unreleased]: https://example.com/compare/v0.1.0...HEAD
[0.1.0]: https://example.com/releases/v0.1.0
`;

// At the fork, [Unreleased] already holds another PR's bullet. The branch adds its bullet
// after that one; the base then cuts [Unreleased] into 0.2.0 by inserting a heading above
// "### Added". Those edits are far enough apart that git replays the branch cleanly, and the
// branch's bullet lands under the new 0.2.0 heading.
const FORK = `# Changelog

## [Unreleased]

### Added

- Other change. [#1](https://example.com/pull/1)

## [0.1.0] - 2026-11-01

### Added

- First release. [#0](https://example.com/pull/0)

${FOOTER}`;

const BRANCH = FORK.replace(
  "- Other change. [#1](https://example.com/pull/1)\n",
  "- Other change. [#1](https://example.com/pull/1)\n- This change. [#2](https://example.com/pull/2)\n",
);

const RELEASED = FORK.replace(
  "## [Unreleased]\n\n### Added",
  "## [Unreleased]\n\n## [0.2.0] - 2026-11-13\n\n### Added",
).replace(
  FOOTER,
  `[Unreleased]: https://example.com/compare/v0.2.0...HEAD
[0.2.0]: https://example.com/compare/v0.1.0...v0.2.0
[0.1.0]: https://example.com/releases/v0.1.0
`,
);

// Builds main at FORK, a feature branch from it with `branchText`, then moves main to
// `mainText`, and rebases the feature branch onto main.
function rebasedRepository(t, branchText, mainText) {
  const dir = scratch(t);
  git(dir, "init", "-q", "-b", "main");
  commitChangelog(dir, FORK, "fork");
  git(dir, "checkout", "-q", "-b", "feature");
  commitChangelog(dir, branchText, "feature");
  git(dir, "checkout", "-q", "main");
  commitChangelog(dir, mainText, "release");
  git(dir, "checkout", "-q", "feature");
  git(dir, "rebase", "-q", "main");
  return dir;
}

test("a clean rebase that moves the branch's bullet under the base's new release fails naming it", (t) => {
  const dir = rebasedRepository(t, BRANCH, RELEASED);
  const rebased = git(dir, "show", "HEAD:CHANGELOG.md");
  assert.match(
    rebased,
    /## \[0\.2\.0\] - 2026-11-13\n\n### Added\n\n- Other change\.[^\n]*\n- This change\./,
  );

  const result = run(dir, "main");
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.report.ok, false);
  assert.deepEqual(result.report.problems, [
    {
      kind: "changed-release",
      section: "## [0.2.0] - 2026-11-13",
      added: ["- This change. [#2](https://example.com/pull/2)"],
      removed: [],
    },
  ]);
});

test("the branch's bullet moved back under [Unreleased] passes", (t) => {
  const dir = rebasedRepository(t, BRANCH, RELEASED);
  const fixed = RELEASED.replace(
    "## [Unreleased]\n",
    "## [Unreleased]\n\n### Added\n\n- This change. [#2](https://example.com/pull/2)\n",
  );
  commitChangelog(dir, fixed, "move bullet back");
  const result = run(dir, "main");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.report, { ok: true, changelog: true, problems: [] });
});

test("a duplicated release section fails", (t) => {
  const dir = rebasedRepository(t, BRANCH, RELEASED);
  const duplicated = RELEASED.replace(
    "## [0.1.0] - 2026-11-01",
    "## [0.2.0] - 2026-11-13\n\n### Added\n\n- Other change. [#1](https://example.com/pull/1)\n\n## [0.1.0] - 2026-11-01",
  );
  commitChangelog(dir, duplicated, "duplicate");
  const result = run(dir, "main");
  assert.equal(result.status, 1);
  assert.deepEqual(
    result.report.problems.map((problem) => [problem.kind, problem.section]),
    [["duplicate-section", "## [0.2.0] - 2026-11-13"]],
  );
});

test("a base release section the branch dropped fails", (t) => {
  const dir = rebasedRepository(t, BRANCH, RELEASED);
  commitChangelog(dir, BRANCH, "drop release");
  const result = run(dir, "main");
  assert.equal(result.status, 1);
  assert.deepEqual(
    result.report.problems.map((problem) => [problem.kind, problem.section]),
    [["missing-release", "## [0.2.0] - 2026-11-13"]],
  );
});

test("a release the branch prepared above every base release passes", (t) => {
  const dir = scratch(t);
  git(dir, "init", "-q", "-b", "main");
  commitChangelog(dir, RELEASED, "release");
  const prepared = RELEASED.replace(
    "## [Unreleased]\n",
    "## [Unreleased]\n\n## [0.3.0] - 2026-11-30\n\n### Fixed\n\n- This change. [#2](https://example.com/pull/2)\n",
  ).replace(
    "[Unreleased]: https://example.com/compare/v0.2.0...HEAD\n",
    "[Unreleased]: https://example.com/compare/v0.3.0...HEAD\n[0.3.0]: https://example.com/compare/v0.2.0...v0.3.0\n",
  );
  git(dir, "checkout", "-q", "-b", "feature");
  commitChangelog(dir, prepared, "chore(version): 0.3.0");
  const result = run(dir, "main");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.report.ok, true);
});

test("a release section the branch adds below a base release fails", (t) => {
  const dir = scratch(t);
  git(dir, "init", "-q", "-b", "main");
  commitChangelog(dir, RELEASED, "release");
  const misplaced = RELEASED.replace(
    "## [0.1.0] - 2026-11-01",
    "## [0.1.5] - 2026-11-30\n\n### Fixed\n\n- This change. [#2](https://example.com/pull/2)\n\n## [0.1.0] - 2026-11-01",
  );
  git(dir, "checkout", "-q", "-b", "feature");
  commitChangelog(dir, misplaced, "misplaced");
  const result = run(dir, "main");
  assert.equal(result.status, 1);
  assert.deepEqual(
    result.report.problems.map((problem) => [problem.kind, problem.section]),
    [["unexpected-release", "## [0.1.5] - 2026-11-30"]],
  );
});

test("a repository with no CHANGELOG.md passes", (t) => {
  const dir = scratch(t);
  git(dir, "init", "-q", "-b", "main");
  writeFileSync(join(dir, "README.md"), "readme\n");
  git(dir, "add", "README.md");
  git(dir, "commit", "-q", "-m", "init");
  const result = run(dir, "main");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.report, { ok: true, changelog: false, problems: [] });
});

test("a base ref git cannot resolve exits 3", (t) => {
  const dir = scratch(t);
  git(dir, "init", "-q", "-b", "main");
  commitChangelog(dir, FORK, "fork");
  const result = run(dir, "origin/nope");
  assert.equal(result.status, 3);
});

test("a missing or extra argument exits 2", (t) => {
  const dir = scratch(t);
  assert.equal(run(dir).status, 2);
  assert.equal(run(dir, "main", "extra").status, 2);
});
