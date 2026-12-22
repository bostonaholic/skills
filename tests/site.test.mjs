import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { classify, reverseCalls } from "../scripts/build-site.mjs";
import { markdown, linkTarget } from "../scripts/markdown.mjs";
import { FRONTMATTER, isIncubating, SKILL_ENTRY, lsFiles, REPO_URL } from "../scripts/catalog.mjs";

test("Markdown escapes inputs and produces unique navigable headings", () => {
  const { html, toc } = markdown(
    "---\na: b\n---\n# Title\n## A\n### A\n#### A\n<img onerror=x> <skill-dir> [a](javascript:alert) [b](DATA:text/html,x) [c](vbscript:x)\n\n```js\n<script>\n```",
  );
  assert.deepEqual(
    toc.map((h) => h.id),
    ["a", "a-1"],
  );
  assert.doesNotMatch(html, /<img|<script|href=|a: b|Title/);
  assert.match(html, /&lt;skill-dir&gt;/);
  assert.match(html, /language-js/);
});
test("Markdown handles list continuation and block boundaries", () => {
  const { html } = markdown(
    "1. first\n\n    continued\n    - **nested**\n\n> ~~gone~~\n\n---\n\n| a | b |\n|---|---|\n| x | y |",
  );
  assert.match(
    html,
    /<ol[^>]*>.*continued.*<ul>.*<strong>nested<\/strong>.*<\/ol>.*<blockquote>.*<del>gone<\/del>.*<hr>.*<table>/s,
  );
});
test("links resolve against skill roots or source directories", () => {
  const source = "skills/demo/references/path.md";
  for (const [url, expected] of [
    ["references/lanes/a.md#x", "/skills/demo/references/lanes/a/#x"],
    ["shared/a.md", REPO_URL + "/blob/main/skills/demo/shared/a.md"],
    ["../../../INSTALL.md", "/guides/install/"],
    ["../../../VISION.md", "/guides/composition/"],
    ["../../../docs/skill-authoring.md", "/guides/authoring/"],
    ["../../../agents/oracle.md", "/agents/oracle/"],
    ["#here", "#here"],
    ["https://example.org", "https://example.org"],
  ])
    assert.equal(linkTarget(url, source), expected);
});
test("taxonomy partitions the active catalog and reverse edges point to callers", () => {
  const skills = [
    { name: "a", calls: ["b"] },
    { name: "b", calls: [] },
  ];
  for (const names of [["a"], ["a", "b", "c"], ["a", "b", "a"]])
    assert.throws(() => classify(skills, { group: names }));
  assert.deepEqual(classify(skills)[0][1], skills);
  assert.deepEqual(reverseCalls(skills).get("b"), ["a"]);
});
test("published routes, assets, fragments, sitemap and search match the active sources", (t) => {
  const out = mkdtempSync(join(tmpdir(), "docs-site-"));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  execFileSync(process.execPath, ["scripts/build-site.mjs", out]);
  const read = (file) => readFileSync(join(out, file), "utf8");
  const expected = new Set([
    "/",
    "/skills/",
    "/guides/",
    "/guides/install/",
    "/guides/composition/",
    "/guides/authoring/",
    "/agents/",
  ]);
  for (const file of lsFiles("agents/*.md")) expected.add("/" + file.slice(0, -3) + "/");
  const refs = lsFiles("skills/*/references/*.md");
  for (const path of lsFiles("skills/*/SKILL.md")) {
    if (!SKILL_ENTRY.test(path) || isIncubating(readFileSync(path, "utf8").match(FRONTMATTER)[1]))
      continue;
    const directory = path.slice(0, -"/SKILL.md".length);
    expected.add("/" + directory + "/");
    assert.equal(read(directory + "/SKILL.md"), readFileSync(directory + "/SKILL.md", "utf8"));
    for (const file of refs)
      if (file.startsWith(directory + "/references/")) expected.add("/" + file.slice(0, -3) + "/");
  }
  const records = JSON.parse(read("search-index.json"));
  assert.equal(records.length, expected.size);
  assert.deepEqual(new Set(records.map((r) => r.url)), expected);
  const sitemap = read("sitemap.xml");
  for (const { url, title, group } of records) {
    assert.ok(title && group);
    assert.ok(sitemap.includes("<loc>https://" + read("CNAME").trim() + url + "</loc>"));
  }
  const files = new Set(readdirSync(out, { recursive: true }).map((f) => "/" + f));
  const pages = new Map(
    [...files]
      .filter((f) => f.endsWith(".html"))
      .map((f) => [f.replace(/index\.html$/, ""), read(f)]),
  );
  assert.deepEqual(new Set(pages.keys()), new Set([...expected, "/404.html"]));
  const errors = new Set();
  for (const [path, html] of pages) {
    assert.doesNotMatch(html, /src="(?!\/)/);
    for (const [, url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (/^https?:\/\//.test(url)) continue;
      const [target, id] = url.split("#");
      const page = pages.get(target || path);
      if ((!page && !files.has(target)) || (id && !page?.includes(`id="${id}"`)))
        errors.add(path + " -> " + url);
    }
  }
  assert.deepEqual([...errors], []);
});

test("emphasis preserves inline code and links with balanced destinations", () => {
  const url = "https://example.org/doc(a(b)c)";
  assert.equal(
    markdown("**Use `<value>`**").html,
    "<p><strong>Use <code>&lt;value&gt;</code></strong></p>",
  );
  for (const target of [url, "<" + url + ">"]) {
    assert.equal(
      markdown("**[docs](" + target + ").**").html,
      `<p><strong><a href="${url}">docs</a>.</strong></p>`,
    );
  }
  assert.equal(markdown("~~[bad](<javascript:alert(1)>)~~").html, "<p><del>bad</del></p>");
  assert.equal(markdown("[**name**](a(b)").html, "<p>[<strong>name</strong>](a(b)</p>");
});
