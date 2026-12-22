const one = (selector) => document.querySelector(selector);
const all = (selector) => [...document.querySelectorAll(selector)];
function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
const theme = one("select");
theme.value = document.documentElement.dataset.theme || "system";
theme.onchange = () => {
  document.documentElement.dataset.theme = theme.value;
  try {
    localStorage.setItem("skills-theme", theme.value);
  } catch {
    /* Storage is optional. */
  }
};

async function fetchFile(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(response.statusText);
  return response;
}
function copy(button, source, fallback) {
  const label = button.textContent;
  button.setAttribute("aria-live", "polite");
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(await source());
      button.textContent = "Copied";
    } catch {
      button.textContent = fallback ? "Selected. Copy manually" : "Open raw link to copy";
      if (fallback) {
        const range = document.createRange();
        range.selectNodeContents(fallback);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
      }
    }
    setTimeout(() => {
      button.textContent = label;
    }, 2500);
  };
}
for (const pre of all("pre")) {
  const wrap = element("div", "");
  wrap.className = "snippet";
  const button = element("button", "Copy");
  pre.replaceWith(wrap);
  wrap.append(pre, button);
  copy(button, () => pre.textContent, pre);
}
const raw = one(".raw");
if (raw) copy(raw, async () => (await fetchFile(raw.previousElementSibling.href)).text());

function installTabs() {
  const list = one(".tabs");
  const panels = all(".panel");
  list.setAttribute("role", "tablist");
  list.setAttribute("aria-label", "Install method");
  const tabs = panels.map((panel, i) => {
    const title = panel.querySelector("h3");
    const tab = element("button", title.textContent);
    title.hidden = true;
    panel.id = "method-" + i;
    tab.id = "tab-" + i;
    tab.setAttribute("role", "tab");
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tab.id);
    tab.setAttribute("aria-controls", panel.id);
    tab.onclick = () => activate(i);
    tab.onkeydown = (event) => {
      const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: panels.length - 1 }[
        event.key
      ];
      if (typeof next !== "number") return;
      event.preventDefault();
      const index = (next + tabs.length) % tabs.length;
      activate(index);
      tabs[index].focus();
    };
    list.append(tab);
    return tab;
  });
  function activate(index) {
    tabs.forEach((tab, i) => {
      tab.tabIndex = i === index ? 0 : -1;
      tab.setAttribute("aria-selected", i === index);
      panels[i].hidden = i !== index;
    });
  }
  activate(0);
}
if (one(".tabs")) installTabs();

function directory() {
  const input = one(".filter input"),
    buttons = all(".categories button"),
    groups = all(".group");
  function filter(index = buttons.findIndex((b) => b.getAttribute("aria-pressed") === "true")) {
    const query = input.value.toLowerCase().trim();
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", i === index));
    groups.forEach((group, i) => {
      for (const row of group.querySelectorAll("section"))
        row.hidden = !row.dataset.match.includes(query);
      group.hidden =
        (index !== 0 && index !== i + 1) || !group.querySelector("section:not([hidden])");
    });
    one("#empty").hidden = groups.some((g) => !g.hidden);
  }
  buttons.forEach((b, i) => {
    b.onclick = () => filter(i);
  });
  input.oninput = () => filter();
  one("#empty button").onclick = () => {
    input.value = "";
    filter(0);
    input.focus();
  };
}
if (one(".filter")) directory();

const drawer = one("#drawer"),
  search = one("#search");
for (const dialog of [drawer, search])
  dialog.querySelector("button").onclick = () => dialog.close();
one(".menu").onclick = () => drawer.showModal();
const sidebar = one(".sidebar");
const narrow = matchMedia("(max-width: 899px)");
function layout() {
  drawer.close();
  if (!sidebar) return;
  if (narrow.matches) drawer.append(sidebar);
  else one("main").prepend(sidebar);
}
layout();
narrow.onchange = layout;

const query = one("#search input"),
  statusLine = one("#search p"),
  results = one("#search div");
let index;
function showResults() {
  if (!index) return;
  const term = query.value.trim().toLowerCase();
  results.replaceChildren();
  const groups = new Map();
  function rank(record) {
    const title = record.title.toLowerCase();
    return title === term ? 0 : title.startsWith(term) ? 1 : 2;
  }
  for (const record of index.toSorted((a, b) => rank(a) - rank(b))) {
    if (![record.title, record.description, record.group].join(" ").toLowerCase().includes(term))
      continue;
    if (!groups.has(record.group)) {
      const group = element("div", "");
      group.append(element("h3", record.group));
      groups.set(record.group, group);
      results.append(group);
    }
    const link = element(
      "a",
      record.group === "References" ? record.description + " / " + record.title : record.title,
    );
    link.href = record.url;
    groups.get(record.group).append(link);
  }
  statusLine.textContent = groups.size ? "" : "No matches";
  results.scrollTop = 0;
}
query.oninput = showResults;
query.onkeydown = (event) => {
  if (event.key === "Escape") {
    event.preventDefault();
    search.close();
    return;
  }
  if (event.key === "Enter") results.querySelector("a")?.click();
  if (event.key === "ArrowDown") {
    event.preventDefault();
    results.querySelector("a")?.focus();
  }
};
async function openSearch() {
  search.showModal();
  query.focus();
  query.select();
  if (!index) {
    statusLine.textContent = "Loading…";
    try {
      index = await (await fetchFile("/search-index.json")).json();
    } catch {
      statusLine.textContent = "Search unavailable. Browse skills below.";
      return;
    }
  }
  showResults();
}
one(".search").onclick = openSearch;
document.addEventListener("keydown", (event) => {
  if (event.target.closest("input,textarea,select,[contenteditable]") || one("dialog[open]"))
    return;
  if (event.key === "/" || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k")) {
    event.preventDefault();
    openSearch();
  }
});
const links = all(".toc a");
if (links.length) {
  const headings = links.map((link) =>
    document.getElementById(decodeURIComponent(link.hash.slice(1))),
  );
  let active;
  function update() {
    const current = links[headings.findLastIndex((h) => h.getBoundingClientRect().top <= 100)];
    if (active === current) return;
    active?.removeAttribute("aria-current");
    active = current;
    active?.setAttribute("aria-current", "location");
  }
  window.addEventListener("scroll", update, { passive: true });
  update();
}
document.documentElement.classList.add("ready");
