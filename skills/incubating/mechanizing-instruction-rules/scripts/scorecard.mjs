#!/usr/bin/env node
// Applies the pre-registered prune rule to unblinded ablation scores and prints the scorecard.
// Usage: scorecard.mjs <prereg.json> <key.json> <scores.json> <opened.json>
//   prereg.json  { margin, replicates, conditions: { <letter>: { files: [path] } } }, written and
//                committed before any run. Each condition's bytes are the sum of its files'
//                bytes in inventory.json, which the script does not read: give them as
//                conditions.<letter>.bytes.
//   key.json     { <id>: <run name> } from blind.mjs.
//   scores.json  { <id>: number } from the judge, one blended score per blinded run.
//   opened.json  { <run name>: [path] }: every agent-facing file each run's transcript shows a
//                tool opening. Repository paths are relative; anything else is absolute.
//   Prints JSON: per condition its scores, median, and opened files; one verdict per adjacent
//   pair by bytes, larger first (keep, drop, or invalid); leaks; and files no run opened.
//   Rule: drop the larger set's extra files unless its median beats the smaller set's by at
//   least margin. A pair with a leaked run is invalid: rerun it, never score it.
//   exit 0  printed the scorecard
//   exit 1  an input cannot be read, or does not match: a run count other than replicates, an
//           unscored ID, a run with no opened list, a run name outside prereg's conditions, or
//           a smaller condition whose files are not all in the next larger one: the score gap
//           of sets that are not nested cannot be put down to the larger set's extra files
//   exit 2  missing arguments; stderr prints the usage line
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const DOC_PATH = fileURLToPath(new URL("../references/ablation.md", import.meta.url));
const SCRIPT = "scorecard.mjs";

class ScorecardError extends Error {}

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// A run leaks when it opened agent-facing text its condition does not hold: a file from another
// condition's set, or any absolute path, such as a user-level skill outside the repository.
function leakedPaths(opened, own, union) {
  return opened.filter((path) => path.startsWith("/") || (union.has(path) && !own.has(path)));
}

function checkPrereg(prereg) {
  const ok =
    typeof prereg?.margin === "number" &&
    Number.isInteger(prereg.replicates) &&
    prereg.replicates > 0 &&
    Object.keys(prereg.conditions ?? {}).length > 1 &&
    Object.values(prereg.conditions).every(
      (c) => typeof c.bytes === "number" && Array.isArray(c.files),
    );
  if (!ok) {
    throw new ScorecardError(
      "prereg needs a numeric margin, a positive integer replicates, and at least two conditions, each with numeric bytes and a files list",
    );
  }
}

export function score({ prereg, key, scores, opened }) {
  checkPrereg(prereg);
  const letters = Object.keys(prereg.conditions);
  const union = new Set(letters.flatMap((c) => prereg.conditions[c].files));
  const byCondition = Object.fromEntries(
    letters.map((c) => [c, { scores: [], opened: new Set() }]),
  );
  const leaks = [];

  for (const [id, run] of Object.entries(key)) {
    const letter = run.split("-")[0];
    if (!byCondition[letter]) throw new ScorecardError(`run ${run} names no condition in prereg`);
    if (typeof scores[id] !== "number") throw new ScorecardError(`blinded run ${id} has no score`);
    if (!Array.isArray(opened[run])) throw new ScorecardError(`run ${run} has no opened list`);
    byCondition[letter].scores.push(scores[id]);
    for (const path of opened[run]) byCondition[letter].opened.add(path);
    const leaked = leakedPaths(opened[run], new Set(prereg.conditions[letter].files), union);
    if (leaked.length) leaks.push({ run, condition: letter, paths: leaked });
  }

  const conditions = {};
  for (const c of letters) {
    const { scores: s, opened: o } = byCondition[c];
    if (s.length !== prereg.replicates) {
      throw new ScorecardError(
        `condition ${c} has ${s.length} runs, prereg says ${prereg.replicates}`,
      );
    }
    conditions[c] = {
      bytes: prereg.conditions[c].bytes,
      scores: s,
      median: median(s),
      opened: [...o].sort(),
    };
  }

  const leakedConditions = new Set(leaks.map((l) => l.condition));
  const order = [...letters].sort((a, b) => conditions[b].bytes - conditions[a].bytes);
  const pairs = order.slice(0, -1).map((larger, i) => {
    const smaller = order[i + 1];
    const delta = conditions[larger].median - conditions[smaller].median;
    const smallFiles = new Set(prereg.conditions[smaller].files);
    const largeFiles = new Set(prereg.conditions[larger].files);
    const missing = [...smallFiles].filter((f) => !largeFiles.has(f));
    if (missing.length) {
      throw new ScorecardError(
        `condition ${smaller} is not nested in ${larger}: ${larger} lacks ${missing.join(", ")}`,
      );
    }
    const extra = prereg.conditions[larger].files.filter((f) => !smallFiles.has(f));
    let verdict = delta >= prereg.margin ? "keep" : "drop";
    if (leakedConditions.has(larger) || leakedConditions.has(smaller)) verdict = "invalid";
    return { larger, smaller, delta, verdict, extra };
  });

  const everOpened = new Set(Object.values(opened).flat());
  return {
    margin: prereg.margin,
    conditions,
    pairs,
    leaks,
    neverOpened: [...union].filter((f) => !everOpened.has(f)).sort(),
  };
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new ScorecardError(`cannot read ${path}: ${error.message}`);
  }
}

function main(args) {
  if (args.length !== 4) {
    process.stderr.write(
      `${SCRIPT}: usage: ${SCRIPT} <prereg.json> <key.json> <scores.json> <opened.json>\n`,
    );
    process.stderr.write(`see ${DOC_PATH}\n`);
    return 2;
  }
  try {
    const [prereg, key, scores, opened] = args.map(readJson);
    process.stdout.write(`${JSON.stringify(score({ prereg, key, scores, opened }), null, 2)}\n`);
    return 0;
  } catch (error) {
    if (!(error instanceof ScorecardError)) throw error;
    process.stderr.write(`${SCRIPT}: ${error.message}\n`);
    process.stderr.write(`see ${DOC_PATH}\n`);
    return 1;
  }
}

// Node realpaths import.meta.url but not argv[1], so a symlinked path needs realpathSync.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
