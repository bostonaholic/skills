# README and site maintenance

This is Matthew Boston's personal collection of software engineering skills for
coding agents. The README and site introduce it with:

> The skills I use to build software with coding agents.

Keep the introduction personal and brief. Do not list capabilities or describe
the collection's extraction history.

## Edit the source

- `scripts/catalog.mjs` owns the subtitle (`LEDE`), the Claude Code install
  command, the copy/paste install prompt, and generated README content.
  Detailed installation steps live in `INSTALL.md`, which `AGENTS.md` links
  for agents following the prompt. Edit it instead of the block between the
  README's `generated:start` and `generated:end` markers.
- Classify each active skill once in `docs/site-taxonomy.json`. Remove its
  entry when it leaves the catalog. Group order determines sidebar and pager
  order. Names sort alphabetically within each group.
- `scripts/build-site.mjs` generates the directory, skill pages and raw copies,
  tracked Markdown references and agents, guides from `INSTALL.md`, `VISION.md`
  and `docs/skill-authoring.md`, search index, sitemap and error page.
  `scripts/markdown.mjs` escapes raw HTML and resolves links from source paths.
  Edit `docs/style.css` for layout and `docs/site.js` for browser behavior.
  Pages builds with Node alone.
- `package.json`, `.claude-plugin/plugin.json`,
  `.claude-plugin/marketplace.json`, `.cursor-plugin/plugin.json`,
  `.goose-plugin/plugin.json`, and `gemini-extension.json` carry the
  package and plugin descriptions.
  Keep them consistent with the personal software engineering focus.

## Generate and check

```sh
npm run readme
npm run site
node scripts/catalog.mjs --check
npm run format:check
node --test tests/catalog.test.mjs tests/site.test.mjs
git diff --check
```

Serve `_site/` at the domain root. Check navigation, search and copy buttons on desktop and mobile. Commit the source and regenerated
README; `_site/` is ignored. Script tests check rendering, not skill behavior.

GitHub Actions builds and deploys the site when changes reach `main`. Follow
[versioning and releases](versioning.md) before merging: site-only and manifest
description-only changes need no version bump.
