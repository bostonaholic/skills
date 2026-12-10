#!/usr/bin/env node

/**
 * Waits for every GitHub Actions run a merge commit started, then reports
 * each run's result.
 *
 *     node "<skill-dir>/scripts/post-merge.mjs" <pr-url> <merge-oid> [--cap-seconds <s>]
 *
 * `<pr-url>` is `https://<host>/<owner>/<repo>/pull/<n>`, and `<merge-oid>` is
 * the `MERGED` commit merge.sh printed, 40 hex characters. `--cap-seconds`
 * bounds the whole run (default 1800). Requires `gh` on PATH, signed in to
 * `<host>`. `POST_MERGE_POLL_SECONDS` overrides the poll interval (default 10)
 * so tests can run without waiting.
 *
 * Steps:
 *
 *   1. Settle: poll `gh run list --commit <merge-oid>` until a run attaches,
 *      or SETTLE_POLLS polls pass. No run after that is the verdict none.
 *   2. Wait: keep polling until every run is completed, or the cap passes.
 *   3. A read that fails is retried, up to READ_ATTEMPTS in a row. It is
 *      never a pass: when every attempt fails the verdict is error.
 *
 * It only reads. It never reruns, cancels, or fixes a run.
 *
 * Stdout, one KEY=VALUE line each, in this order:
 *
 *   VERDICT=pass|fail|none|timeout|error
 *   RUN=<result> <workflow name>   one line per run, on pass, fail, and
 *                                  timeout. <result> is the run's conclusion,
 *                                  or its status while it is unfinished
 *
 * Exit codes:
 *
 *   0    pass: every run concluded success, skipped, or neutral; or none:
 *        the merge commit started no run
 *   1    fail: a run concluded anything else
 *   2    usage: wrong arguments, a malformed URL, or a malformed oid.
 *        Nothing ran
 *   4    error: gh could not list the runs, or printed malformed JSON
 *   124  timeout: the cap passed with a run unfinished
 *   127  gh is missing
 */

import { spawn } from "node:child_process";
import { realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const SCRIPT = "post-merge.mjs";
// The skill file that explains each exit code.
const DOC_PATH = fileURLToPath(new URL("../SKILL.md", import.meta.url));
const USAGE = `${SCRIPT}: usage: ${SCRIPT} https://<host>/<owner>/<repo>/pull/<n> <merge-oid> [--cap-seconds <s>]\n`;

const PR_URL_PATTERN = /^https:\/\/([^/]+)\/([^/]+)\/([^/]+)\/pull\/[0-9]+$/;
const OID_PATTERN = /^[0-9a-f]{40}$/;
// The same bound as ci-gate.mjs: thirty minutes covers a full run on most projects.
const DEFAULT_CAP_SECONDS = 1800;
const DEFAULT_POLL_SECONDS = 10;
// Runs attach within a minute of a push: 6 polls 10 seconds apart.
const SETTLE_POLLS = 6;
// One dropped connection or 5xx from the API should not end a wait of many minutes.
const READ_ATTEMPTS = 3;
// gh run list returns 20 runs unless told otherwise; 100 is its page size.
const RUN_LIMIT = 100;
const PASSING_CONCLUSIONS = new Set(["success", "skipped", "neutral"]);

const EXIT = {
  pass: 0,
  none: 0,
  fail: 1,
  usage: 2,
  error: 4,
  timeout: 124,
  missing: 127,
};

class PostMergeError extends Error {
  constructor(verdict, message) {
    super(message);
    this.verdict = verdict;
  }
}

function runGh(args) {
  return new Promise((resolve, reject) => {
    const child = spawn("gh", args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", (error) => {
      if (error.code === "ENOENT")
        reject(new PostMergeError("missing", "missing required tool: gh"));
      else reject(new PostMergeError("error", `cannot run gh: ${error.message}`));
    });
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });
}

function parseRuns(stdout) {
  try {
    const runs = JSON.parse(stdout);
    return Array.isArray(runs) ? runs : null;
  } catch {
    return null;
  }
}

async function readRuns({ host, owner, repo }, oid, pollSeconds) {
  const args = [
    "run",
    "list",
    "--repo",
    `${host}/${owner}/${repo}`,
    "--commit",
    oid,
    "--limit",
    String(RUN_LIMIT),
    "--json",
    "databaseId,workflowName,status,conclusion",
  ];
  let failure;
  for (let attempt = 1; attempt <= READ_ATTEMPTS; attempt++) {
    const result = await runGh(args);
    const runs = result.code === 0 ? parseRuns(result.stdout) : null;
    if (runs) return runs;
    failure =
      result.code === 0
        ? { stderr: "", message: "gh run list printed output that is not a JSON list" }
        : { stderr: result.stderr, message: `gh run list exited ${result.code}` };
    if (attempt < READ_ATTEMPTS) await sleep(pollSeconds * 1000);
  }
  if (failure.stderr) {
    process.stderr.write(failure.stderr.endsWith("\n") ? failure.stderr : `${failure.stderr}\n`);
  }
  throw new PostMergeError("error", `${failure.message}, ${READ_ATTEMPTS} times in a row`);
}

const finished = (run) => run.status === "completed";
const resultOf = (run) => (finished(run) ? run.conclusion : run.status);

async function waitForRuns(repository, oid, { deadline, pollSeconds }, report) {
  for (let poll = 1; ; poll++) {
    report.runs = await readRuns(repository, oid, pollSeconds);
    if (report.runs.length === 0) {
      if (poll >= SETTLE_POLLS) return "none";
    } else if (report.runs.every(finished)) {
      return report.runs.every((run) => PASSING_CONCLUSIONS.has(run.conclusion)) ? "pass" : "fail";
    }
    if (Date.now() >= deadline) return "timeout";
    await sleep(pollSeconds * 1000);
  }
}

function parseArgs(argv) {
  const [url, oid, ...rest] = argv;
  const match = PR_URL_PATTERN.exec(url ?? "");
  if (!match || !OID_PATTERN.test(oid ?? "")) return null;
  let capSeconds = DEFAULT_CAP_SECONDS;
  if (rest.length === 2 && rest[0] === "--cap-seconds" && /^[0-9]+$/.test(rest[1])) {
    capSeconds = Number(rest[1]);
  } else if (rest.length !== 0) {
    return null;
  }
  const [, host, owner, repo] = match;
  return { repository: { host, owner, repo }, oid, capSeconds };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main(argv) {
  const args = parseArgs(argv);
  const pollSeconds = Number(process.env.POST_MERGE_POLL_SECONDS ?? DEFAULT_POLL_SECONDS);
  if (!args || !Number.isFinite(pollSeconds) || pollSeconds < 0) {
    process.stderr.write(USAGE);
    process.stderr.write(`see ${DOC_PATH}\n`);
    return EXIT.usage;
  }
  const deadline = Date.now() + args.capSeconds * 1000;
  const report = { runs: [] };
  let verdict;
  try {
    verdict = await waitForRuns(args.repository, args.oid, { deadline, pollSeconds }, report);
  } catch (error) {
    if (!(error instanceof PostMergeError)) throw error;
    process.stderr.write(`${SCRIPT}: ${error.message}\n`);
    process.stderr.write(`see ${DOC_PATH}\n`);
    process.stdout.write("VERDICT=error\n");
    return EXIT[error.verdict];
  }
  const lines = [`VERDICT=${verdict}`];
  for (const run of report.runs) lines.push(`RUN=${resultOf(run)} ${run.workflowName}`);
  process.stdout.write(`${lines.join("\n")}\n`);
  return EXIT[verdict];
}

// Node realpaths import.meta.url but not argv[1], so a symlinked path needs realpathSync.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  process.exitCode = await main(process.argv.slice(2));
}
