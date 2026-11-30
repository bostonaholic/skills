#!/usr/bin/env node
// Canonical file: shared/scripts/changelog-rebase-check.mjs at the repository root. Edit it
// there, then run npm run sync-shared.
// Checks that a rebase left CHANGELOG.md's released sections as the base has them, so the
// branch's new bullets sit only under [Unreleased] or under a release it prepared itself.
// Usage: changelog-rebase-check.mjs <base-ref>
//   Compares CHANGELOG.md at HEAD against CHANGELOG.md at <base-ref>, both at the repository
//   root. A section starts at each `## ` line; link reference definitions are ignored.
// Output (stdout): { ok, changelog, problems: [{ kind, section, added?, removed? }] }
//   changelog is false when HEAD or <base-ref> has no CHANGELOG.md; nothing is compared.
//   kind duplicate-section   HEAD has the heading more than once
//   kind missing-release     a base release heading is absent at HEAD
//   kind changed-release     a base release body differs at HEAD; added and removed list the
//                            non-blank lines only one side has (both empty: lines reordered)
//   kind unexpected-release  a release heading the base lacks sits below a base release
//   exit 0  ok is true
//   exit 1  ok is false; stderr lists each problem
//   exit 2  wrong arguments; stderr prints the usage line
//   exit 3  printed nothing; git cannot run, the working directory is not in a git work tree,
//           or <base-ref> names no commit
// Read-only: every git call is a read and passes --no-optional-locks.
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const DOC_PATH = fileURLToPath(new URL("../changelog-rebase-check.md", import.meta.url));
const SCRIPT = "changelog-rebase-check.mjs";
const USAGE = `${SCRIPT}: usage: ${SCRIPT} <base-ref>`;
const CHANGELOG = "CHANGELOG.md";
const LINK_DEFINITION = /^\[[^\]]+\]:\s/;
const UNRELEASED = /^## \[?unreleased\]?/i;

class GitError extends Error {}

function git(...args) {
  const result = spawnSync("git", ["--no-optional-locks", ...args], { encoding: "utf8" });
  if (result.error) throw new GitError(`git cannot run: ${result.error.message}`);
  return result;
}

function changelogAt(ref) {
  const commit = git("rev-parse", "--verify", "--quiet", `${ref}^{commit}`);
  if (commit.status !== 0) throw new GitError(`${ref} names no commit`);
  const shown = git("show", `${commit.stdout.trim()}:${CHANGELOG}`);
  return shown.status === 0 ? shown.stdout : null;
}

function sections(text) {
  const result = [{ heading: "", lines: [] }];
  for (const line of text.split("\n")) {
    if (line.startsWith("## ")) result.push({ heading: line.trimEnd(), lines: [] });
    else if (!LINK_DEFINITION.test(line)) result.at(-1).lines.push(line);
  }
  return result.slice(1);
}

function body(lines) {
  return lines.join("\n").trim();
}

function linesOnlyIn(left, right) {
  const remaining = new Map();
  for (const line of right.filter((line) => line.trim()))
    remaining.set(line, (remaining.get(line) ?? 0) + 1);
  return left.filter((line) => {
    if (!line.trim()) return false;
    const count = remaining.get(line) ?? 0;
    if (count === 0) return true;
    remaining.set(line, count - 1);
    return false;
  });
}

function compare(headText, baseText) {
  const head = sections(headText);
  const baseReleases = sections(baseText).filter(({ heading }) => !UNRELEASED.test(heading));
  const baseHeadings = new Set(baseReleases.map(({ heading }) => heading));
  const problems = [];

  const seen = new Set();
  for (const { heading } of head) {
    if (seen.has(heading)) problems.push({ kind: "duplicate-section", section: heading });
    seen.add(heading);
  }

  for (const release of baseReleases) {
    const match = head.find(({ heading }) => heading === release.heading);
    if (!match) {
      problems.push({ kind: "missing-release", section: release.heading });
      continue;
    }
    if (body(match.lines) === body(release.lines)) continue;
    problems.push({
      kind: "changed-release",
      section: release.heading,
      added: linesOnlyIn(match.lines, release.lines),
      removed: linesOnlyIn(release.lines, match.lines),
    });
  }

  const firstBaseIndex = head.findIndex(({ heading }) => baseHeadings.has(heading));
  head.forEach(({ heading }, index) => {
    if (UNRELEASED.test(heading) || baseHeadings.has(heading)) return;
    if (firstBaseIndex !== -1 && index > firstBaseIndex)
      problems.push({ kind: "unexpected-release", section: heading });
  });

  return problems;
}

function describe(problem) {
  const lines = [`${problem.kind}: ${problem.section}`];
  for (const line of problem.added ?? []) lines.push(`  only on this branch: ${line}`);
  for (const line of problem.removed ?? []) lines.push(`  only on the base: ${line}`);
  return lines.join("\n");
}

function main(args) {
  if (args.length !== 1 || args[0].startsWith("-")) {
    process.stderr.write(`${USAGE}\nsee ${DOC_PATH}\n`);
    return 2;
  }
  let headText;
  let baseText;
  try {
    headText = changelogAt("HEAD");
    baseText = changelogAt(args[0]);
  } catch (error) {
    if (!(error instanceof GitError)) throw error;
    process.stderr.write(`${SCRIPT}: ${error.message}\nsee ${DOC_PATH}\n`);
    return 3;
  }
  if (headText === null || baseText === null) {
    process.stdout.write(`${JSON.stringify({ ok: true, changelog: false, problems: [] })}\n`);
    return 0;
  }
  const problems = compare(headText, baseText);
  const ok = problems.length === 0;
  process.stdout.write(`${JSON.stringify({ ok, changelog: true, problems }, null, 2)}\n`);
  if (ok) return 0;
  process.stderr.write(
    `${SCRIPT}: ${CHANGELOG} released sections differ from ${args[0]}\n` +
      `${problems.map(describe).join("\n")}\nsee ${DOC_PATH}\n`,
  );
  return 1;
}

// Node realpaths import.meta.url but not argv[1], so a symlinked path needs realpathSync.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
