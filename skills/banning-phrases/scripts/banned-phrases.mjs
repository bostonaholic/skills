#!/usr/bin/env node
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  renameSync,
  rmdirSync,
  writeFileSync,
  unlinkSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const CONSOLIDATION_THRESHOLD = 8;
const header = "# Banned phrases\n\n## Consolidated patterns\n\n";
const exact = "## Exact phrases\n\n```text\n";
const end = "```\n";

function target() {
  let file = resolve(
    process.env.BANNED_PHRASES_FILE || join(homedir(), ".agents", "banned-phrases.md"),
  );
  const seen = new Set();
  while (lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink()) {
    if (seen.has(file)) throw new Error("Circular banned phrases link");
    seen.add(file);
    file = resolve(dirname(file), readlinkSync(file));
  }
  return file;
}

function normalize(value) {
  return value
    .replace(/[‘’]/gu, "'")
    .replace(/[“”]/gu, '"')
    .replaceAll("*", "")
    .replace(/\s+/gu, " ")
    .trim()
    .toLowerCase();
}

function check(value) {
  if (!normalize(value) || /[\r\n\u2028\u2029]/u.test(value) || value.includes("```"))
    throw new Error("Expected a nonempty single line without a code fence");
}

function parse(text) {
  const split = text.indexOf(exact);
  if (!text.startsWith(header) || split < header.length || !text.endsWith(end))
    throw new Error(
      "Expected Banned phrases, Consolidated patterns and a fenced Exact phrases section ending in a newline",
    );
  const body = text.slice(header.length, split);
  const patterns = body ? body.split("\n\n").slice(0, -1) : [];
  if (
    patterns.length % 2 ||
    patterns
      .map((part, i) =>
        i % 2 === 0 ? /^### \S.*$/u.test(part) : /^- Bad: ".+"\n- Good: ".+"$/u.test(part),
      )
      .includes(false) ||
    (body && !body.endsWith("\n\n"))
  )
    throw new Error("Expected ### title, blank line, then quoted Bad and Good bullets");
  const block = text.slice(split + exact.length, -end.length);
  if (block && !block.endsWith("\n")) throw new Error("Closing fence must be on its own line");
  const phrases = block ? block.slice(0, -1).split("\n") : [];
  phrases.forEach(check);
  if (new Set(phrases.map(normalize)).size !== phrases.length)
    throw new Error("Duplicate normalized phrase");
  return { phrases, patterns: patterns.length / 2 };
}

function status(path, { phrases, patterns }) {
  return {
    path,
    count: phrases.length,
    patterns,
    consolidate: phrases.length >= CONSOLIDATION_THRESHOLD,
  };
}

function add(file, arg) {
  check(arg);
  let phrase = arg.trim();
  if (phrase.length >= 2 && ['""', "''", "‘’", "“”"].includes(phrase[0] + phrase.at(-1)))
    phrase = phrase.slice(1, -1).trim();
  check(phrase);
  mkdirSync(dirname(file), { recursive: true });
  const lock = file + ".lock";
  mkdirSync(lock);
  try {
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (stat && !stat.isFile()) throw new Error("Expected a regular phrase file");
    const text = stat ? readFileSync(file, "utf8") : header + exact + end;
    const data = parse(text);
    const key = normalize(phrase);
    const added = !data.phrases.some((item) => normalize(item) === key);
    if (added) {
      const tmp = file + "." + randomUUID();
      writeFileSync(tmp, text.slice(0, -end.length) + phrase + "\n" + end, {
        flag: "wx",
        mode: stat?.mode ?? 0o600,
      });
      try {
        renameSync(tmp, file);
      } catch (error) {
        unlinkSync(tmp);
        throw error;
      }
      data.phrases.push(phrase);
    }
    return { ...status(file, data), added };
  } finally {
    rmdirSync(lock);
  }
}

function main([command, ...args]) {
  if (
    !["add", "path", "validate", "list", "status"].includes(command) ||
    args.length !== (command === "add" ? 1 : 0)
  )
    throw new Error("Usage: banned-phrases.mjs add <phrase> | path | list | status | validate");
  const file = target();
  if (command === "path") return file;
  if (command === "add") return JSON.stringify(add(file, args[0]));
  const data = parse(readFileSync(file, "utf8"));
  return JSON.stringify(command === "list" ? data.phrases : status(file, data));
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    console.log(main(process.argv.slice(2)));
  } catch (error) {
    console.error(error.message);
    console.error("see " + resolve(import.meta.dirname, "../SKILL.md"));
    process.exitCode = 2;
  }
}
