import { posix } from "node:path";
import { FRONTMATTER, REPO_URL } from "./catalog.mjs";

export const guides = new Map([
  ["INSTALL.md", "/guides/install/"],
  ["VISION.md", "/guides/composition/"],
  ["docs/skill-authoring.md", "/guides/authoring/"],
]);
export function escapeHtml(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function route(path) {
  if (guides.has(path)) return guides.get(path);
  if (/^agents\/[^/]+\.md$|^skills\/[^/]+\/references\/.+\.md$/.test(path))
    return "/" + path.slice(0, -3) + "/";
  if (/^skills\/[^/]+\/SKILL\.md$/.test(path)) return "/" + posix.dirname(path) + "/";
  return REPO_URL + "/blob/main/" + path;
}

export function linkTarget(url, source) {
  if (/^(https?:\/\/|#)/i.test(url)) return url;
  if (/[:\\\s]|^\/\//.test(url)) return null;
  const [, file, suffix] = url.match(/^([^?#]*)(.*)$/);
  const skill = source.match(/^skills\/[^/]+/)?.[0];
  const base = skill && /^(references|shared)\//.test(file) ? skill : posix.dirname(source);
  const path = posix.resolve("/", base, file).slice(1);
  return route(path) + suffix;
}

function destination(text, start) {
  if (text[start] === "<") {
    const end = text.indexOf(">", start + 1);
    if (end < 0 || text[end + 1] !== ")") return null;
    return { url: text.slice(start + 1, end), next: end + 2 };
  }
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === "(") depth++;
    if (text[i] === ")") {
      if (!depth) return { url: text.slice(start, i), next: i + 1 };
      depth--;
    }
  }
  return null;
}

// Escape leaf text once. Only the renderer can emit tags.
export function inline(text, source, links = true) {
  const tokens =
    /``(.+?)``|`([^`]+)`|\[([^\]]+)\]\(|(\*\*|~~|\*|(?<!\w)__?)(?=\S)(.+?)\4(?!\w)|<(https?:\/\/[^<>\s]+)>/g;
  let result = "",
    start = 0;
  let match;
  while ((match = tokens.exec(text))) {
    const [, longCode, code, label, marker, content, auto] = match;
    const target = label && destination(text, tokens.lastIndex);
    if (label && !target) {
      tokens.lastIndex = match.index + 1;
      continue;
    }
    if (target) tokens.lastIndex = target.next;
    result += escapeHtml(text.slice(start, match.index));
    start = tokens.lastIndex;
    if (code || longCode) result += "<code>" + escapeHtml(code ?? longCode) + "</code>";
    else if (marker) {
      const tag = marker === "~~" ? "del" : marker.length === 2 ? "strong" : "em";
      result += `<${tag}>${inline(content, source, links)}</${tag}>`;
    } else {
      const href = links && linkTarget(target?.url ?? auto, source);
      const title = auto ? escapeHtml(auto) : inline(label, source, false);
      result += href ? `<a href="${escapeHtml(href)}">${title}</a>` : title;
    }
  }
  return result + escapeHtml(text.slice(start));
}

const item = /^(\s*)([-+*]|\d+[.)])\s+(.*)$/;
const fence = /^(`{3,}|~{3,})(.*)$/;
const rule = /^(?:-{3,}|\*{3,}|_{3,})$/;
const heading = /^(#{1,6})\s+(.+)$/;
const cells = (line) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replaceAll("\\|", "|"));

export function markdown(input, source = "") {
  const toc = [],
    ids = new Set();
  function blocks(lines) {
    let i = 0;
    const html = [];
    function startsTable(n) {
      return (
        lines[n]?.includes("|") &&
        lines[n + 1]?.includes("|") &&
        cells(lines[n + 1]).every((c) => /^:?-+:?$/.test(c))
      );
    }
    while (i < lines.length) {
      const line = lines[i++].trim();
      if (!line) continue;
      const open = line.match(fence),
        h = line.match(heading),
        first = line.match(item);
      if (open) {
        const code = [];
        while (i < lines.length && !lines[i].trim().startsWith(open[1])) code.push(lines[i++]);
        i++;
        const lang = open[2].trim().split(/\s/)[0];
        html.push(
          `<pre><code${lang ? ` class="language-${escapeHtml(lang)}"` : ""}>${escapeHtml(code.join("\n"))}</code></pre>`,
        );
      } else if (h) {
        const level = Math.max(2, h[1].length);
        const title = h[2].replaceAll(/[`*~]/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
        const slug =
          title
            .toLowerCase()
            .replace(/[^\p{L}\p{N}_ -]/gu, "")
            .replaceAll(" ", "-") || "section";
        let id = slug,
          n = 0;
        while (ids.has(id)) id = slug + "-" + ++n;
        ids.add(id);
        if (level <= 3) toc.push({ level, id, title });
        html.push(`<h${level} id="${id}">${inline(h[2], source)}</h${level}>`);
      } else if (rule.test(line)) html.push("<hr>");
      else if (line.startsWith(">")) {
        const quote = [line.slice(1).trimStart()];
        while (i < lines.length && /^\s*>/.test(lines[i]))
          quote.push(lines[i++].replace(/^\s*> ?/, ""));
        html.push("<blockquote>" + blocks(quote) + "</blockquote>");
      } else if (startsTable(i - 1)) {
        const row = (s, tag) =>
          "<tr>" +
          cells(s)
            .map((c) => `<${tag}>${inline(c, source)}</${tag}>`)
            .join("") +
          "</tr>";
        i++;
        html.push('<div class="table"><table><thead>' + row(line, "th") + "</thead><tbody>");
        while (i < lines.length && lines[i].includes("|")) html.push(row(lines[i++], "td"));
        html.push("</tbody></table></div>");
      } else if (first) {
        const ordered = /^\d/.test(first[2]),
          tag = ordered ? "ol" : "ul";
        html.push(ordered ? `<ol start="${parseInt(first[2], 10)}">` : "<ul>");
        i--;
        const indent = lines[i].match(item)[1].length;
        while (i < lines.length) {
          const m = lines[i].match(item);
          if (!m || m[1].length !== indent || /^\d/.test(m[2]) !== ordered) break;
          const content = [m[3]],
            width = lines[i++].length - m[3].length;
          while (i < lines.length) {
            const next = lines[i];
            if (next.trim() && next.search(/\S/) <= indent) break;
            content.push(next.slice(Math.min(width, next.search(/\S/))));
            i++;
          }
          html.push("<li>" + blocks(content) + "</li>");
        }
        html.push(`</${tag}>`);
      } else {
        const paragraph = [line];
        while (i < lines.length) {
          const next = lines[i].trim();
          if (
            !next ||
            item.test(next) ||
            heading.test(next) ||
            rule.test(next) ||
            fence.test(next) ||
            next.startsWith(">") ||
            startsTable(i)
          )
            break;
          paragraph.push(next);
          i++;
        }
        html.push("<p>" + inline(paragraph.join(" "), source) + "</p>");
      }
    }
    return html.join("\n");
  }
  const body = input
    .replace(FRONTMATTER, "")
    .trimStart()
    .replace(/^# [^\n]*(?:\n|$)/, "");
  return { html: blocks(body.split(/\r?\n/)), toc };
}
