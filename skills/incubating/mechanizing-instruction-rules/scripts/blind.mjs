#!/usr/bin/env node
// Copies each ablation run's diff and probe output under a random ID, with every term that names
// the run removed, so a judge cannot tell which condition produced it.
// Usage: blind.mjs <runs-dir> <out-dir> [--strip <term>]...
//   <runs-dir> holds one directory per run, named <condition>-<replicate> (A-1, B-3). Every regular
//   file in it is copied as text.
//   Writes <out-dir>/runs/<id>/<file> for the judge and <out-dir>/key.json ({ <id>: <run name> })
//   for unblinding. Never give the judge key.json.
//   Removed from every copied file: each run name, every --strip term (branch names, worktree paths), git index lines, and hex strings of 7 to 40
//   characters, the lengths of short and full git object IDs. Bare condition letters stay: "A" is
//   also an English word, so name anything that holds one, such as a branch, with --strip.
//   exit 0  wrote the blinded copies and printed <out-dir>
//   exit 1  a bad run directory name, an empty runs directory, an existing <out-dir>, or a read
//           or write failure; stderr names it
//   exit 2  missing arguments; stderr prints the usage line
import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DOC_PATH = fileURLToPath(new URL("../references/ablation.md", import.meta.url));
const SCRIPT = "blind.mjs";
const RUN_NAME = /^[A-Z]-\d+$/;
// 8 hex characters: enough to keep run IDs unique across a handful of runs.
const ID_BYTES = 4;

class BlindError extends Error {}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function scrub(text, terms) {
  let out = text
    .split("\n")
    .filter((line) => !/^index [0-9a-f]+\.\.[0-9a-f]+/.test(line))
    .join("\n")
    .replace(/\b[0-9a-f]{7,40}\b/g, "<sha>");
  for (const term of [...terms].sort((a, b) => b.length - a.length)) {
    const word = /^\w+$/.test(term);
    const pattern = word ? `\\b${escape(term)}\\b` : escape(term);
    out = out.replace(new RegExp(pattern, "g"), "<redacted>");
  }
  return out;
}

export function blind(
  runsDir,
  outDir,
  extraTerms,
  makeId = () => randomBytes(ID_BYTES).toString("hex"),
) {
  const runs = readdirSync(runsDir, { withFileTypes: true }).filter((e) => e.isDirectory());
  if (runs.length === 0) throw new BlindError(`${runsDir} holds no run directories`);
  for (const run of runs) {
    if (!RUN_NAME.test(run.name)) {
      throw new BlindError(`run directory ${run.name} is not named <condition>-<replicate>`);
    }
  }
  if (existsSync(outDir)) throw new BlindError(`${outDir} already exists`);
  const terms = [...runs.map((r) => r.name), ...extraTerms];
  const key = {};
  for (const run of runs) {
    let id;
    do id = makeId();
    while (key[id]);
    key[id] = run.name;
    const target = join(outDir, "runs", id);
    mkdirSync(target, { recursive: true });
    for (const file of readdirSync(join(runsDir, run.name), { withFileTypes: true })) {
      if (!file.isFile()) continue;
      const text = readFileSync(join(runsDir, run.name, file.name), "utf8");
      writeFileSync(join(target, file.name), scrub(text, terms));
    }
  }
  writeFileSync(join(outDir, "key.json"), `${JSON.stringify(key, null, 2)}\n`);
  return key;
}

function parseArgs(args) {
  const positional = [];
  const strip = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--strip" && args[i + 1]) strip.push(args[(i += 1)]);
    else if (args[i].startsWith("--")) return null;
    else positional.push(args[i]);
  }
  return positional.length === 2 ? { runsDir: positional[0], outDir: positional[1], strip } : null;
}

function main(args) {
  const parsed = parseArgs(args);
  if (!parsed) {
    process.stderr.write(`${SCRIPT}: usage: ${SCRIPT} <runs-dir> <out-dir> [--strip <term>]...\n`);
    process.stderr.write(`see ${DOC_PATH}\n`);
    return 2;
  }
  try {
    blind(parsed.runsDir, parsed.outDir, parsed.strip);
  } catch (error) {
    if (!(error instanceof BlindError) && !error.code) throw error;
    process.stderr.write(`${SCRIPT}: ${error.message}\n`);
    process.stderr.write(`see ${DOC_PATH}\n`);
    return 1;
  }
  process.stdout.write(`${parsed.outDir}\n`);
  return 0;
}

// Node realpaths import.meta.url but not argv[1], so a symlinked path needs realpathSync.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
