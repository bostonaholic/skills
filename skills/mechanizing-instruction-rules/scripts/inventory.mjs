#!/usr/bin/env node
// Lists every tracked agent-facing text file in the repository with its byte size and kind.
// Usage: inventory.mjs
//   Run inside the repository. Prints JSON to stdout:
//   { commit, totals: { <kind>: bytes }, files: [{ path, kind, bytes, linkTo? }] }
//   A tracked symlink counts 0 bytes and names its target in linkTo, so a CLAUDE.md that links
//   to AGENTS.md is not counted twice.
//   kind is instruction (AGENTS.md, CLAUDE.md, and other root instruction files), rule (editor
//   rule directories), skill (a file in a directory that holds a SKILL.md), or doc (any other
//   Markdown file).
//   exit 0  printed the inventory
//   exit 1  git failed or a listed file cannot be read; stderr names it
//   exit 2  an argument was given; stderr prints the usage line
import { execFileSync } from "node:child_process";
import { lstatSync, readlinkSync, realpathSync } from "node:fs";
import { join, posix } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DOC_PATH = fileURLToPath(new URL("../SKILL.md", import.meta.url));
const SCRIPT = "inventory.mjs";

const INSTRUCTION_NAMES = new Set([
  "AGENTS.md",
  "CLAUDE.md",
  "GEMINI.md",
  ".cursorrules",
  ".windsurfrules",
  "copilot-instructions.md",
]);
const RULE_DIRS = [".cursor/rules/", ".windsurf/rules/", ".clinerules/", ".github/instructions/"];
const TEXT_EXTENSIONS = [".md", ".mdc"];

class InventoryError extends Error {}

function skillDirs(paths) {
  return new Set(
    paths.filter((p) => posix.basename(p) === "SKILL.md").map((p) => posix.dirname(p)),
  );
}

function insideSkill(path, dirs) {
  for (let dir = posix.dirname(path); dir !== "."; dir = posix.dirname(dir)) {
    if (dirs.has(dir)) return true;
  }
  return false;
}

export function classify(paths) {
  const dirs = skillDirs(paths);
  const files = [];
  for (const path of paths) {
    const name = posix.basename(path);
    const isText = TEXT_EXTENSIONS.some((ext) => name.endsWith(ext));
    let kind = null;
    if (INSTRUCTION_NAMES.has(name)) kind = "instruction";
    else if (RULE_DIRS.some((dir) => `/${path}`.includes(`/${dir}`))) kind = "rule";
    else if (isText && insideSkill(path, dirs)) kind = "skill";
    else if (isText) kind = "doc";
    if (kind) files.push({ path, kind });
  }
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

function git(args, cwd) {
  try {
    return execFileSync("git", ["--no-optional-locks", ...args], { cwd, encoding: "utf8" });
  } catch (error) {
    throw new InventoryError(`git ${args.join(" ")} failed: ${error.message}`);
  }
}

export function collect(cwd) {
  const top = git(["rev-parse", "--show-toplevel"], cwd).trim();
  const commit = git(["rev-parse", "--verify", "HEAD"], top).trim();
  const paths = git(["ls-files", "-z"], top).split("\0").filter(Boolean);
  const totals = {};
  const files = classify(paths).map(({ path, kind }) => {
    let stats;
    try {
      stats = lstatSync(join(top, path));
    } catch (error) {
      throw new InventoryError(`cannot read ${path}: ${error.message}`);
    }
    if (stats.isSymbolicLink()) {
      return { path, kind, bytes: 0, linkTo: readlinkSync(join(top, path)) };
    }
    totals[kind] = (totals[kind] ?? 0) + stats.size;
    return { path, kind, bytes: stats.size };
  });
  return { commit, totals, files };
}

function main(args) {
  if (args.length > 0) {
    process.stderr.write(`${SCRIPT}: usage: ${SCRIPT}\n`);
    process.stderr.write(`see ${DOC_PATH}\n`);
    return 2;
  }
  try {
    process.stdout.write(`${JSON.stringify(collect(process.cwd()), null, 2)}\n`);
    return 0;
  } catch (error) {
    if (!(error instanceof InventoryError)) throw error;
    process.stderr.write(`${SCRIPT}: ${error.message}\n`);
    process.stderr.write(`see ${DOC_PATH}\n`);
    return 1;
  }
}

// Node realpaths import.meta.url but not argv[1], so a symlinked path needs realpathSync.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
