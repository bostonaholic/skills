// Fails when the Claude Code plugin manifest stops shipping exactly the published skills and agents, when its
// version drifts from package.json, when a marketplace stops pointing at this plugin from the
// repository root, or when the Cursor plugin manifest ships a different plugin than the Claude Code one. Skills are enumerated with `git ls-files`, so untracked directories never count.
// Also fails when root package.json declares a dependency or the root tracks a lockfile, because a
// plugin install of the repository root installs those packages for every user.
// Also fails when a SKILL.md is nested deeper than skills/<name>/, when its frontmatter name
// differs from that directory, when an incubating skill (metadata.status: incubating) is published,
// or when an archived entrypoint is not skills/deprecated/<name>/SKILL.md.disabled.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const PLUGIN = ".claude-plugin/plugin.json";
const MARKETPLACE = ".claude-plugin/marketplace.json";
const CURSOR_PLUGIN = ".cursor-plugin/plugin.json";
const CURSOR_MARKETPLACE = ".cursor-plugin/marketplace.json";
const GOOSE_PLUGIN = ".goose-plugin/plugin.json";
const GEMINI_EXTENSION = "gemini-extension.json";
const SKILL_ENTRY = /^skills\/[^/]+\/SKILL\.md$/;
const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---/;

function readJson(path) {
  assert.ok(existsSync(path), `missing ${path}`);
  return JSON.parse(readFileSync(path, "utf8"));
}

function trackedUnderSkills() {
  return execFileSync("git", ["ls-files", "-z", "--", "skills"], { encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
}

function frontmatter(path) {
  return readFileSync(path, "utf8").match(FRONTMATTER)?.[1] ?? "";
}

function incubating(text) {
  return /^[ \t]+status:[ \t]*incubating[ \t]*$/m.test(text);
}

function skillName(text) {
  const value = text.match(/^name:[ \t]*(.*)$/m)?.[1].trim() ?? "";
  if (value.startsWith('"') && value.endsWith('"')) return JSON.parse(value);
  if (value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1);
  return value;
}

function publishedSkillPaths() {
  return trackedUnderSkills()
    .filter((path) => SKILL_ENTRY.test(path) && !incubating(frontmatter(path)))
    .map((path) => `./${path.slice(0, -"/SKILL.md".length)}`)
    .sort();
}

test("the plugin skills array lists every published skill once and nothing else", () => {
  const tracked = publishedSkillPaths();
  assert.ok(tracked.length > 0, "found no tracked skills/<name>/SKILL.md");
  const listed = readJson(PLUGIN).skills;
  assert.ok(Array.isArray(listed), `${PLUGIN} has no skills array`);
  assert.deepEqual([...listed].sort(), tracked);
});

test("the plugin agents array lists every tracked agent once and nothing else", () => {
  const tracked = execFileSync("git", ["ls-files", "-z", "--", "agents/*.md"], { encoding: "utf8" })
    .split("\0")
    .filter((path) => /^agents\/[^/]+\.md$/.test(path))
    .map((path) => `./${path}`)
    .sort();
  assert.deepEqual([...(readJson(PLUGIN).agents ?? [])].sort(), tracked);
});

test("the plugin version equals the package.json version", () => {
  assert.equal(readJson(PLUGIN).version, readJson("package.json").version);
});

test("the plugin root declares no npm dependencies and tracks no lockfile", () => {
  const manifest = readJson("package.json");
  const declared = [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
  ].filter((key) => key in manifest);
  const lockfiles = execFileSync(
    "git",
    ["ls-files", "-z", "--", "package-lock.json", "npm-shrinkwrap.json", "bun.lock", "bun.lockb"],
    { encoding: "utf8" },
  )
    .split("\0")
    .filter(Boolean);
  assert.deepEqual({ declared, lockfiles }, { declared: [], lockfiles: [] });
});

test("the marketplace lists the plugin by its name with source ./", () => {
  const plugin = readJson(PLUGIN);
  assert.ok(plugin.name, `${PLUGIN} has no name`);
  const entries = (readJson(MARKETPLACE).plugins ?? []).map(({ name, source }) => ({
    name,
    source,
  }));
  assert.deepEqual(entries, [{ name: plugin.name, source: "./" }]);
});

test("the Cursor plugin ships the same name, version, skills, and agents as the Claude Code plugin", () => {
  const pick = ({ name, version, skills, agents }) => ({ name, version, skills, agents });
  assert.deepEqual(pick(readJson(CURSOR_PLUGIN)), pick(readJson(PLUGIN)));
});

test("every SKILL.md is skills/<name>/SKILL.md and its frontmatter name matches the directory", () => {
  const entries = trackedUnderSkills().filter((path) => path.endsWith("/SKILL.md"));
  const nested = entries.filter((path) => !SKILL_ENTRY.test(path));
  assert.deepEqual(nested, [], `SKILL.md nested deeper than skills/<name>/: ${nested.join(", ")}`);
  const mismatches = entries.flatMap((path) => {
    const directory = path.split("/")[1];
    const name = skillName(frontmatter(path));
    return name === directory ? [] : [`${path}: name "${name}" differs from "${directory}"`];
  });
  assert.deepEqual(mismatches, []);
});

test("archived entrypoints are skills/deprecated/<name>/SKILL.md.disabled", () => {
  const strays = trackedUnderSkills()
    .filter((path) => path.endsWith("/SKILL.md.disabled"))
    .filter((path) => !/^skills\/deprecated\/[^/]+\/SKILL\.md\.disabled$/.test(path));
  assert.deepEqual(strays, []);
});

test("incubating skills set metadata.status and stay out of the published manifests", () => {
  const incubatingPaths = trackedUnderSkills().filter(
    (path) => SKILL_ENTRY.test(path) && incubating(frontmatter(path)),
  );
  assert.ok(incubatingPaths.length > 0, "found no incubating skill");
  const published = new Set(readJson(PLUGIN).skills);
  const leaked = incubatingPaths
    .map((path) => `./${path.slice(0, -"/SKILL.md".length)}`)
    .filter((path) => published.has(path));
  assert.deepEqual(leaked, []);
});

test("the Claude Code marketplace lists the same skills as the plugin", () => {
  const plugin = readJson(PLUGIN);
  const entry = (readJson(MARKETPLACE).plugins ?? [])[0];
  assert.deepEqual([...(entry?.skills ?? [])].sort(), [...plugin.skills].sort());
});

test("the Cursor marketplace lists this plugin from the repository root", () => {
  const plugin = readJson(PLUGIN);
  const entries = (readJson(CURSOR_MARKETPLACE).plugins ?? []).map(({ name, source }) => ({
    name,
    source,
  }));
  assert.deepEqual(entries, [{ name: plugin.name, source: "./" }]);
});

test("the Gemini extension name and version match the Claude Code plugin", () => {
  const extension = readJson(GEMINI_EXTENSION);
  const plugin = readJson(PLUGIN);
  assert.equal(extension.name, plugin.name);
  assert.equal(extension.version, plugin.version);
  assert.equal(typeof extension.description, "string");
  assert.ok(extension.description.length > 0);
});

test("the Goose plugin ships the same name, version, and exclusive published skills as the Claude Code plugin", () => {
  const goose = readJson(GOOSE_PLUGIN);
  const plugin = readJson(PLUGIN);
  assert.equal(goose.name, plugin.name);
  assert.equal(goose.version, plugin.version);
  assert.equal(typeof goose.description, "string");
  assert.ok(goose.description.length > 0);
  assert.equal(goose.skills?.exclusive, true);
  assert.deepEqual([...(goose.skills?.paths ?? [])].sort(), [...plugin.skills].sort());
});
