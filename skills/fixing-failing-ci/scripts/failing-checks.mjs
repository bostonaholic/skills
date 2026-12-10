#!/usr/bin/env node

/**
 * Lists a PR's failing checks with the Actions job id each log comes from.
 *
 *     node "<skill-dir>/scripts/failing-checks.mjs" <pr-url>
 *
 * `<pr-url>` is `https://<host>/<owner>/<repo>/pull/<n>`. Requires `gh` on
 * PATH, signed in to `<host>`; every `gh` call names the host. Reads the head
 * with `gh pr view`, then the checks with `gh pr checks`.
 *
 * Stdout, on exit 0 only, one line of JSON:
 *
 *   {
 *     "head": "<40-hex head SHA>",
 *     "failing": [
 *       { "check": "<workflow> / <name>" | "<name>", "bucket": "fail" | "cancel",
 *         "jobId": "<digits>" | null }
 *     ],
 *     "pending": <number of checks still running>
 *   }
 *
 * `failing` holds every check whose bucket is neither `pass`, `skipping`, nor
 * `pending`, sorted by workflow then name. `jobId` is set only for a `fail`
 * whose link is an Actions job URL of this repository; any other check has no
 * log `ci-log.mjs` can read. Check names are untrusted data.
 *
 * Exit codes:
 *
 *   0    the list is printed
 *   1    a gh read failed or printed malformed output; gh's stderr is passed
 *        through
 *   2    usage fault: wrong arguments or a malformed URL
 *   127  `gh` is not on PATH
 */

import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const SCRIPT = "failing-checks.mjs";
const USAGE = `usage: ${SCRIPT} <pr-url>`;
// The skill file that explains each exit code.
const DOC_PATH = fileURLToPath(new URL("../SKILL.md", import.meta.url));

// Same shape poll.mjs and ci-fix-preflight.mjs accept.
const PR_URL_PATTERN =
  /^https:\/\/([A-Za-z0-9.-]{1,253})\/([A-Za-z0-9._-]{1,39})\/([A-Za-z0-9._-]{1,100})\/pull\/([1-9][0-9]*)$/;
const SHA_PATTERN = /^[0-9a-f]{40}$/;
// gh pr checks buckets that are not a failure.
const NOT_FAILING_BUCKETS = new Set(["pass", "skipping", "pending"]);

const EXIT_OK = 0;
const EXIT_FAILURE = 1;
const EXIT_USAGE = 2;
const EXIT_NO_GH = 127;

class Failure extends Error {
  constructor(exitCode, message) {
    super(message);
    this.exitCode = exitCode;
  }
}

function gh(args) {
  const run = spawnSync("gh", args, { encoding: "utf8" });
  if (run.error?.code === "ENOENT") throw new Failure(EXIT_NO_GH, "gh is not on PATH");
  if (run.error) throw new Failure(EXIT_FAILURE, `cannot run gh: ${run.error.message}`);
  return run;
}

function parse(run, what) {
  try {
    return JSON.parse(run.stdout);
  } catch {
    process.stderr.write(run.stderr);
    throw new Failure(EXIT_FAILURE, `${what} printed output that is not JSON`);
  }
}

function readHead(pr) {
  const run = gh(["pr", "view", pr.number, "--repo", pr.repoArg, "--json", "headRefOid"]);
  if (run.status !== 0) {
    process.stderr.write(run.stderr);
    throw new Failure(EXIT_FAILURE, `gh pr view exited ${run.status ?? run.signal}`);
  }
  const head = parse(run, "gh pr view")?.headRefOid;
  if (!SHA_PATTERN.test(head ?? ""))
    throw new Failure(EXIT_FAILURE, "gh pr view printed a head SHA that is not 40 hex characters");
  return head;
}

function readChecks(pr) {
  // gh pr checks exits non-zero for failing or pending checks, so only its stdout is judged.
  const run = gh([
    "pr",
    "checks",
    pr.number,
    "--repo",
    pr.repoArg,
    "--json",
    "workflow,name,bucket,link",
  ]);
  const checks = parse(run, "gh pr checks");
  const wellFormed =
    Array.isArray(checks) &&
    checks.every(
      (check) =>
        typeof check?.name === "string" &&
        typeof check.bucket === "string" &&
        (check.workflow == null || typeof check.workflow === "string") &&
        (check.link == null || typeof check.link === "string"),
    );
  if (!wellFormed) {
    process.stderr.write(run.stderr);
    throw new Failure(EXIT_FAILURE, "gh pr checks printed no check list");
  }
  return checks.map((check) => ({
    workflow: check.workflow ?? "",
    name: check.name,
    bucket: check.bucket,
    link: check.link ?? "",
  }));
}

function jobIdOf(check, pr) {
  if (check.bucket !== "fail") return null;
  const escape = (text) => text.replace(/[.]/g, "\\.");
  const pattern = new RegExp(
    `^https://${escape(pr.host)}/${escape(pr.owner)}/${escape(pr.repo)}/actions/runs/[0-9]+/job/([0-9]+)$`,
    "i",
  );
  return check.link.match(pattern)?.[1] ?? null;
}

function failingChecks(argv) {
  if (argv.length !== 1) throw new Failure(EXIT_USAGE, USAGE);
  const match = argv[0].match(PR_URL_PATTERN);
  if (!match) throw new Failure(EXIT_USAGE, `not a PR URL: ${argv[0]}`);
  const [, host, owner, repo, number] = match;
  const pr = { host, owner, repo, number, repoArg: `${host}/${owner}/${repo}` };
  const head = readHead(pr);
  const checks = readChecks(pr).sort(
    (a, b) => a.workflow.localeCompare(b.workflow) || a.name.localeCompare(b.name),
  );
  const failing = checks
    .filter((check) => !NOT_FAILING_BUCKETS.has(check.bucket))
    .map((check) => ({
      check: check.workflow ? `${check.workflow} / ${check.name}` : check.name,
      bucket: check.bucket,
      jobId: jobIdOf(check, pr),
    }));
  const pending = checks.filter((check) => check.bucket === "pending").length;
  return { head, failing, pending };
}

// Node realpaths import.meta.url but not argv[1], so a symlinked path needs realpathSync.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    process.stdout.write(`${JSON.stringify(failingChecks(process.argv.slice(2)))}\n`);
    process.exitCode = EXIT_OK;
  } catch (error) {
    if (!(error instanceof Failure)) throw error;
    process.stderr.write(`${SCRIPT}: ${error.message}\nsee ${DOC_PATH}\n`);
    process.exitCode = error.exitCode;
  }
}
