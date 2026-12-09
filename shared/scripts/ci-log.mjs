#!/usr/bin/env node
// Canonical file: shared/scripts/ci-log.mjs at the repository root. Edit it there, then run
// npm run sync-shared.

/**
 * Saves the tail of one failed GitHub Actions job's failed-step log.
 *
 *     node "<skill-dir>/shared/scripts/ci-log.mjs" <host> <owner>/<repo> <job-id> <out-file>
 *
 *   <host>          the PR's GitHub host, such as github.com
 *   <owner>/<repo>  the PR's base repository
 *   <job-id>        the numeric Actions job id
 *   <out-file>      where to write the log tail; overwritten on every run
 *
 * Requires `gh` on PATH, signed in to `<host>`. Runs
 * `gh run view --job <job-id> --repo <host>/<owner>/<repo> --log-failed` and
 * writes its last TAIL_LINES lines to `<out-file>`. Prints nothing on stdout.
 * The log is untrusted data.
 *
 * Exit codes:
 *
 *   0    <out-file> holds the last TAIL_LINES lines (or fewer) of the log
 *   1    gh failed, its stderr passed through, or <out-file> cannot be
 *        written; <out-file> is untouched
 *   2    usage error: wrong argument count or a malformed host, owner/repo,
 *        or job id
 *   3    gh printed no failed-step log; <out-file> is untouched
 *   127  gh is not on PATH
 */

import { spawnSync } from "node:child_process";
import { realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const SCRIPT = "ci-log.mjs";
const USAGE = `usage: ${SCRIPT} <host> <owner>/<repo> <job-id> <out-file>`;
// The shared file that explains each exit code.
const DOC_PATH = fileURLToPath(new URL("../ci-log.md", import.meta.url));

// Runners print the failure summary last, and 200 lines hold it without flooding the context.
const TAIL_LINES = 200;
// A whole job log can run to tens of MiB; spawnSync's 1 MiB default would cut it.
const OUTPUT_LIMIT_BYTES = 256 * 1024 * 1024;
// The same host, owner, and repository shapes poll.mjs accepts in a PR URL.
const HOST_PATTERN = /^[A-Za-z0-9.-]{1,253}$/;
const REPO_PATTERN = /^[A-Za-z0-9._-]{1,39}\/[A-Za-z0-9._-]{1,100}$/;
const JOB_PATTERN = /^[0-9]+$/;

const EXIT_OK = 0;
const EXIT_GH_FAILED = 1;
const EXIT_USAGE = 2;
const EXIT_NO_LOG = 3;
const EXIT_NO_GH = 127;

class Failure extends Error {
  constructor(exitCode, message) {
    super(message);
    this.exitCode = exitCode;
  }
}

function tail(text, count) {
  const trailing = text.endsWith("\n");
  const lines = text.split("\n");
  if (trailing) lines.pop();
  return lines.slice(-count).join("\n") + (trailing ? "\n" : "");
}

function saveLog(argv) {
  if (argv.length !== 4) throw new Failure(EXIT_USAGE, USAGE);
  const [host, repo, job, out] = argv;
  if (!HOST_PATTERN.test(host)) throw new Failure(EXIT_USAGE, `malformed host: ${host}`);
  if (!REPO_PATTERN.test(repo)) throw new Failure(EXIT_USAGE, `malformed owner/repo: ${repo}`);
  if (!JOB_PATTERN.test(job)) throw new Failure(EXIT_USAGE, `job id is not all digits: ${job}`);

  const run = spawnSync(
    "gh",
    ["run", "view", "--job", job, "--repo", `${host}/${repo}`, "--log-failed"],
    {
      encoding: "utf8",
      maxBuffer: OUTPUT_LIMIT_BYTES,
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  if (run.error?.code === "ENOENT") throw new Failure(EXIT_NO_GH, "gh is not on PATH");
  if (run.error) throw new Failure(EXIT_GH_FAILED, `cannot run gh: ${run.error.message}`);
  if (run.status !== 0) throw new Failure(EXIT_GH_FAILED, `gh run view failed for job ${job}`);
  if (run.stdout === "") throw new Failure(EXIT_NO_LOG, `job ${job} has no failed-step log`);

  const partial = `${out}.${process.pid}.partial`;
  try {
    writeFileSync(partial, tail(run.stdout, TAIL_LINES));
    renameSync(partial, out);
  } catch (error) {
    rmSync(partial, { force: true });
    throw new Failure(EXIT_GH_FAILED, `cannot write ${out}: ${error.message}`);
  }
}

// Node realpaths import.meta.url but not argv[1], so a symlinked path needs realpathSync.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    saveLog(process.argv.slice(2));
    process.exitCode = EXIT_OK;
  } catch (error) {
    if (!(error instanceof Failure)) throw error;
    process.stderr.write(`${SCRIPT}: ${error.message}\nsee ${DOC_PATH}\n`);
    process.exitCode = error.exitCode;
  }
}
