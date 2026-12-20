#!/usr/bin/env node
// Generates static documentation, raw skill files, search data and sitemap from
// repository sources. Pages requires only Node and Git. All assets are local.
// A static file that is missing, a symlink, or resolves outside the repository (for example
// through a symlinked docs/) exits 1 before anything is written.
//   node scripts/build-site.mjs <out>
// Acts on the git repository at the working directory.
import {
  copyFileSync,
  readFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { join, dirname, basename } from "node:path";
import { pathToFileURL } from "node:url";
import {
  CLAUDE_CODE_INSTALL_COMMAND,
  CatalogError,
  INSTALL_DOC,
  INSTALL_PROMPT,
  lsFiles,
  invocation,
  invokedBy,
  FRONTMATTER,
  LEDE,
  NPX_ADD_SKILL,
  REPO_URL,
  loadCatalog,
} from "./catalog.mjs";

const TITLE = "bostonaholic/skills";
const STATIC_FILES = ["style.css", "site.js", "CNAME"];

import { escapeHtml as e, markdown, guides, route } from "./markdown.mjs";

function read(file) {
  if (realpathSync(file) !== join(realpathSync("."), file))
    throw new CatalogError("Symlink in " + file);
  return readFileSync(file, "utf8");
}

export function classify(catalog, taxonomy) {
  if (taxonomy === undefined) return [["Skills", catalog]];
  const remaining = new Map(catalog.map((s) => [s.name, s]));
  const groups = Object.entries(taxonomy).map(([group, names]) => [
    group,
    [...names].sort().map((name) => {
      if (!remaining.has(name)) throw new CatalogError("Duplicate or stale skill: " + name);
      const skill = remaining.get(name);
      remaining.delete(name);
      return skill;
    }),
  ]);
  if (remaining.size)
    throw new CatalogError("Unclassified skills: " + [...remaining.keys()].join(", "));
  return groups;
}

const brand = "bostonaholic <span>/</span> <code>skills</code>";
const nav =
  '<a href="/skills/">Skills</a><a href="/guides/install/">Install</a><a href="/guides/">Guides</a><a href="/agents/">Agents</a>';
function page(title, body, sidebar = "") {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(title === TITLE ? title : title + " · " + TITLE)}</title>
<script>try{document.documentElement.dataset.theme=localStorage.getItem("skills-theme")||"system"}catch{}</script>
<link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/style.css"><script defer src="/site.js"></script></head>
<body><a class="skip" href="#main">Skip to content</a>
<header><div><button class="menu js" aria-haspopup="dialog">Menu</button><a class="brand" href="/">${brand}</a>
<nav aria-label="Primary">${nav}</nav>
<button class="search js" aria-haspopup="dialog">Search <kbd>⌘ K</kbd></button>
<select class="js" aria-label="Color theme"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select>
<a class="github" href="${REPO_URL}">GitHub</a></div></header>
<dialog id="drawer" aria-label="Navigation"><button>Close</button><nav aria-label="Primary">${nav}<a href="${REPO_URL}">GitHub</a></nav></dialog>
<dialog id="search" aria-label="Search documentation"><button>Close</button><label>Search documentation<input autofocus type="search"></label><p role="status"></p><div></div><a href="/skills/">Browse skills</a></dialog>
<main id="main" class="${sidebar ? "shell" : "wide"}">${sidebar}${body}</main>
<footer>MIT License · <a href="${REPO_URL}">github.com/bostonaholic/skills</a></footer></body></html>\n`;
}
const pre = (text) => `<pre><code>${e(text)}</code></pre>`;
function hero(install) {
  const methods = [
    ["Claude Code", CLAUDE_CODE_INSTALL_COMMAND],
    ["Agent prompt", INSTALL_PROMPT],
  ];
  if (install) {
    for (const [label, heading] of [
      ["Goose", "Goose"],
      ["Cursor", "Cursor"],
      ["npx", "Any agent, whole set"],
    ]) {
      const section = install.split(/^## /m).find((s) => s.startsWith(heading + "\n"));
      const command = section?.match(/^```\w*\n([\s\S]+?)\n```/m)?.[1];
      if (!command) throw new CatalogError("Missing install example: " + heading);
      methods.push([label, command]);
    }
  }
  return `<div class="hero"><div><h1 class="brand">${brand}</h1><p>${e(LEDE)}</p>
<a href="/guides/composition/">How skills compose</a> · <a href="/guides/authoring/">Write a skill</a></div>
<div id="install"><h2>Install</h2><div class="tabs"></div>${methods.map(([method, command]) => `<div class="panel"><h3>${method}</h3>${pre(command)}</div>`).join("")}
<a href="/guides/install/">All installation methods →</a></div></div>`;
}
function usage(skill) {
  const { command, phrase } = invocation(skill);
  return (
    [command && `<code>${e(command)}</code>`, phrase && `say &quot;${e(phrase)}&quot;`]
      .filter(Boolean)
      .join(", or ") || "Automatic"
  );
}
const skillLink = (name) => `<a href="/skills/${e(name)}/"><code>${e(name)}</code></a>`;
const installSkill = (s) => pre(NPX_ADD_SKILL.replace("<name>", s.name));
function directory(groups, home) {
  const h = home ? "h2" : "h1";
  return `<div class="filter"><${h} id="skills">Skills</${h}><label class="js">Filter skills <input type="search" placeholder="Name, purpose or phrase"></label></div>
<div class="categories js">${["All", ...groups.map(([name]) => name)].map((name, i) => `<button aria-pressed="${i === 0}">${e(name)}</button>`).join("")}</div>
<p hidden id="empty">No matching skills. <button>Clear filters</button></p>
${groups
  .map(
    ([label, skills]) =>
      `<div class="group"><h3>${e(label)}</h3>${skills
        .map(
          (
            s,
          ) => `<section id="${e(s.name)}" data-match="${e([s.name, s.displayName, s.description, s.summary, s.say, invocation(s).command].join(" ").toLowerCase())}">
<h4>${skillLink(s.name)}</h4><div><p>${e(s.summary)}.</p><p>Usage: ${usage(s)}</p></div>
<details><summary>Install<span class="sr"> ${e(s.name)}</span></summary>${s.userInvoked ? "Explicit invocation only." : ""}${installSkill(s)}<a href="${REPO_URL}/tree/main/${e(s.directory)}">Source</a></details></section>`,
        )
        .join("")}</div>`,
  )
  .join("")}`;
}
function sidebar(groups, current) {
  return `<nav class="sidebar" aria-label="Skill groups">${groups.map(([label, skills]) => `<details ${skills.includes(current) ? "open" : ""}><summary>${e(label)}</summary>${skills.map((s) => `<a ${s === current ? 'aria-current="page"' : ""} href="/skills/${e(s.name)}/">${e(s.name)}</a>`).join("")}</details>`).join("")}</nav>`;
}
function documentPage(doc, groups, skill, extra = "", after = "") {
  const { title, file, html, toc } = doc;
  const links = toc
    .map(({ level, id, title: label }) => `<a class="l${level}" href="#${id}">${e(label)}</a>`)
    .join("");
  const parent =
    skill && file.includes("/references/")
      ? skillLink(skill.name)
      : skill
        ? '<a href="/skills/">Skills</a>'
        : file.startsWith("agents/")
          ? '<a href="/agents/">Agents</a>'
          : '<a href="/guides/">Guides</a>';
  return page(
    title,
    `<article><nav aria-label="Breadcrumb"><a href="/">Home</a> / ${parent}</nav>
<h1>${e(title)}</h1>
${links ? `<details class="inline"><summary>On this page</summary>${links}</details>` : ""}
${extra}${html}<p><a href="${REPO_URL}/blob/main/${e(file)}">View source on GitHub</a></p>${after}</article>
${links ? `<nav class="toc" aria-label="On this page"><strong>On this page</strong>${links}</nav>` : ""}`,
    sidebar(groups, skill),
  );
}

export function reverseCalls(skills) {
  const reverse = new Map(skills.map((s) => [s.name, []]));
  for (const skill of skills)
    for (const target of skill.calls) reverse.get(target)?.push(skill.name);
  return reverse;
}
function overview(skill, reverse) {
  const graph = [
    ["Calls", skill.calls],
    ["Called by", reverse.get(skill.name)],
  ]
    .map(([label, names]) =>
      names.length ? `<p>${label} ${names.map(skillLink).join(", ")}</p>` : "",
    )
    .join("");
  return `<code>${e(skill.name)}</code><p class="lede">${e(skill.summary)}.</p><p>${e(skill.description)}</p>
<p>Usage: ${usage(skill)}</p><div class="meta"><span>Invoked by ${e(invokedBy(skill, new Set(reverse.get(skill.name).length ? [skill.name] : [])))}</span>
${skill.frequencies.length ? `<span>Runs ${e(skill.frequencies.join(", "))}</span>` : ""}</div>
${installSkill(skill)}${graph}<p><a href="/${e(skill.directory)}/SKILL.md">Raw Markdown</a> <button class="js raw">Copy Markdown</button></p><hr>`;
}

function generate() {
  const taxonomy = "docs/site-taxonomy.json";
  const groups = classify(
    loadCatalog(),
    existsSync(taxonomy) ? JSON.parse(read(taxonomy)) : undefined,
  );
  const skills = groups.flatMap(([, list]) => list);
  const reverse = reverseCalls(skills);
  const files = new Map(),
    search = [];
  function add(url, html, title, group, description = "") {
    const path = url + "index.html";
    if (files.has(path)) throw new CatalogError("Duplicate page " + url);
    files.set(path, html);
    search.push({ url, title, group, description });
  }
  function parse(file) {
    const raw = read(file);
    const title = raw.replace(FRONTMATTER, "").match(/^# (.+)$/m)?.[1] ?? basename(file, ".md");
    return { file, title, raw, ...markdown(raw, file) };
  }
  const install = existsSync(INSTALL_DOC) ? read(INSTALL_DOC).replaceAll("\r\n", "\n") : "";
  add("/", page(TITLE, hero(install) + directory(groups, true)), TITLE, "Home");
  add("/skills/", page("Skills", directory(groups, false)), "Skills", "Directory");
  for (const [label, paths] of [
    ["Guides", [...guides.keys()].filter((path) => existsSync(path))],
    ["Agents", lsFiles("agents/*.md").filter((file) => /^agents\/[^/]+\.md$/.test(file))],
  ]) {
    let body = `<h1>${label}</h1>`;
    for (const file of paths) {
      const doc = parse(file),
        url = route(file);
      const intro = doc.html.match(/<p>.*?<\/p>/s)?.[0] ?? "";
      body += `<h2><a href="${e(url)}">${e(doc.title)}</a></h2>${intro}`;
      add(url, documentPage(doc, groups), doc.title, label, doc.toc.map((h) => h.title).join(" "));
    }
    add("/" + label.toLowerCase() + "/", page(label, body), label, "Directory");
  }
  const references = lsFiles("skills/*/references/*.md");
  for (const [i, s] of skills.entries()) {
    const doc = parse(s.directory + "/SKILL.md");
    doc.title = s.displayName;
    files.set(doc.file, doc.raw);
    let after = "";
    for (const file of references.filter((path) => path.startsWith(s.directory + "/references/"))) {
      const ref = parse(file);
      add(route(file), documentPage(ref, groups, s), ref.title, "References", s.name);
      if (!after) after = "<h2>References</h2>";
      after += `<p><a href="${e(route(file))}">${e(ref.title)}</a></p>`;
    }
    after += `<nav class="pager" aria-label="Adjacent skills">${i ? "Previous " + skillLink(skills[i - 1].name) : ""} ${skills[i + 1] ? "Next " + skillLink(skills[i + 1].name) : ""}</nav>`;
    add(
      route(doc.file),
      documentPage(doc, groups, s, overview(s, reverse), after),
      s.name,
      "Skills",
      s.displayName + " " + s.description + " " + s.summary,
    );
  }
  files.set(
    "404.html",
    page("Page not found", '<h1>Page not found</h1><a href="/skills/">Browse skills</a>'),
  );
  files.set(
    "favicon.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#006554"/><path d="M21 5 11 27" stroke="#faf9f5" stroke-width="4"/></svg>',
  );
  files.set("search-index.json", JSON.stringify(search));
  const origin = "https://" + e(read("docs/CNAME").trim());
  files.set(
    "sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${search.map(({ url }) => `<url><loc>${origin}${e(url)}</loc></url>`).join("")}</urlset>`,
  );
  return files;
}

function build(out) {
  const missing = STATIC_FILES.map((file) => join("docs", file)).filter(
    (path) => !existsSync(path),
  );
  if (missing.length) throw new CatalogError(`missing ${missing.join(", ")}`);
  const linked = STATIC_FILES.map((file) => join("docs", file)).filter((path) =>
    lstatSync(path).isSymbolicLink(),
  );
  if (linked.length)
    throw new CatalogError(`${linked.join(", ")}: is a symlink; refusing to copy it`);
  const root = realpathSync(".");
  const outside = STATIC_FILES.map((file) => join("docs", file)).filter(
    (path) => realpathSync(path) !== join(root, path),
  );
  if (outside.length)
    throw new CatalogError(`${outside.join(", ")}: resolves outside ${root}; refusing to copy it`);
  const files = generate();
  mkdirSync(out, { recursive: true });
  for (const [path, data] of files) {
    const dest = join(out, path);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, data);
  }
  for (const file of STATIC_FILES) copyFileSync(join("docs", file), join(out, file));
}

// Node realpaths import.meta.url but not argv[1], so a symlinked path needs realpathSync.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  if (process.argv.length !== 3 || !process.argv[2]) {
    console.error("usage: node scripts/build-site.mjs <out>");
    process.exit(1);
  }
  try {
    build(process.argv[2]);
  } catch (error) {
    if (!(error instanceof CatalogError)) throw error;
    console.error(error.message);
    process.exit(1);
  }
}
