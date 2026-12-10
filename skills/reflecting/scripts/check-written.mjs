#!/usr/bin/env node

/**
 * After an apply-turn write, say whether a file holds each approved text.
 *
 *     node "<skill-dir>/scripts/check-written.mjs" <file> <text-file>...
 *
 *     import { holdsText } from "<skill-dir>/scripts/check-written.mjs";
 *
 *   <file>       the file that was written
 *   <text-file>  a file holding one approved item's text, so text drawn from
 *                a source never appears in a command line
 *
 * Each run of whitespace counts as one space on both sides, so text that the
 * write re-wrapped or indented to fit the file still counts as present. The
 * words and punctuation must match exactly. It reads files and writes none.
 *
 * Stdout, when every file was read: one line per text file, in argument
 * order, `present: <text-file>` or `missing: <text-file>`.
 *
 * Exit codes:
 *
 *   0  the file holds every text
 *   1  usage, or a file that cannot be read, on stderr as `usage: ...` or
 *      `cannot read ...`. Nothing is printed on stdout
 *   3  the file lacks at least one text, each named on a `missing:` line
 */

import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

// The skill file that explains each exit code.
const DOC_PATH = fileURLToPath(new URL("../references/applying-edits.md", import.meta.url));

const oneSpaced = (text) => text.replace(/\s+/g, " ").trim();

/** Whether `fileText` holds `approvedText`, with each whitespace run as one space. */
export function holdsText(fileText, approvedText) {
  const wanted = oneSpaced(approvedText);
  return wanted !== "" && oneSpaced(fileText).includes(wanted);
}

// CLI entry point: runs only on direct execution, never on import.
// Node realpaths import.meta.url but not argv[1], so a symlinked path needs realpathSync.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const stop = (message) => {
    process.stderr.write(`${message}\nsee ${DOC_PATH}\n`);
    process.exit(1);
  };
  const read = (path) => {
    try {
      return readFileSync(path, "utf8");
    } catch (error) {
      return stop(`cannot read ${path}: ${error.code ?? error.message}`);
    }
  };

  const [file, ...textFiles] = process.argv.slice(2);
  if (file === undefined || textFiles.length === 0) {
    stop("usage: check-written.mjs <file> <text-file>...");
  }
  const fileText = read(file);
  const rows = textFiles.map((path) => ({ path, present: holdsText(fileText, read(path)) }));
  process.stdout.write(
    rows.map((row) => `${row.present ? "present" : "missing"}: ${row.path}\n`).join(""),
  );
  process.exit(rows.every((row) => row.present) ? 0 : 3);
}
