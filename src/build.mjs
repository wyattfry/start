#!/usr/bin/env node
// Lightweight static-site builder for the Kids Start Page.
// Reads data/links.json + src/styles.css and writes index.html.
// No dependencies — run with: node src/build.mjs

import { readFile, writeFile, access } from "node:fs/promises";
import { constants } from "node:fs";
import { join } from "node:path";
import {
  root,
  slug,
  flatten,
  validateData,
  findDuplicateSlugs,
  readableTextColor,
} from "./lib.mjs";

// Escape text for safe insertion into HTML.
const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Deterministic pastel color per tile, derived from its title so colors
// stay stable across builds and never need hand-picking.
function colorFor(seed) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = h % 360;
  const accentSat = 65;
  const accentLight = 52;
  return {
    bg: `hsl(${hue} 70% 90%)`,
    fg: `hsl(${hue} 60% 26%)`,
    accent: `hsl(${hue} ${accentSat}% ${accentLight}%)`,
    // Badge text sits on `accent`, whose perceived lightness varies a lot by
    // hue at a fixed HSL lightness (e.g. yellow vs. blue) — pick black/white
    // per-hue instead of assuming white always reads well.
    accentText: readableTextColor(hue, accentSat, accentLight),
  };
}

const exists = (p) =>
  access(p, constants.F_OK).then(() => true).catch(() => false);

async function tile(item) {
  const c = colorFor(item.title);
  const b = colorFor(item.category);
  const shot = `shots/${slug(item.title)}.png`;
  const hasShot = await exists(join(root, shot));
  const thumb = hasShot
    ? `<span class="tile-shot" style="background-image:url('${esc(shot)}')"></span>`
    : `<span class="tile-shot tile-shot--placeholder"><span class="tile-emoji">${esc(item.emoji || "🔗")}</span></span>`;
  return `      <a class="tile" href="${esc(item.url)}" style="--bg:${c.bg};--fg:${c.fg};--accent:${c.accent}"${item.desc ? ` title="${esc(item.desc)}"` : ""
    }>
        ${thumb}
        <span class="tile-badge" style="--bbg:${b.accent};--bfg:${b.accentText};">${esc(item.categoryEmoji || "📁")} ${esc(item.category)}</span>
        <span class="tile-body">
          <span class="tile-title">${esc(item.emoji || "🔗")} ${esc(item.title)}</span>
          ${item.desc ? `<span class="tile-desc">${esc(item.desc)}</span>` : ""}
        </span>
      </a>`;
}

const data = JSON.parse(await readFile(join(root, "data", "links.json"), "utf8"));

const validationErrors = validateData(data);
if (validationErrors.length) {
  console.error("data/links.json is invalid:");
  for (const err of validationErrors) console.error(`  - ${err}`);
  process.exit(1);
}

const css = await readFile(join(root, "src", "styles.css"), "utf8");
const items = flatten(data).sort((a, b) => (a.title > b.title) ? 1 : ((b.title > a.title) ? -1 : 0));

const duplicateSlugs = findDuplicateSlugs(items);
if (duplicateSlugs.length) {
  console.error("Duplicate screenshot slugs in data/links.json (titles normalize to the same shots/*.png filename):");
  for (const { slugValue, titles } of duplicateSlugs) {
    console.error(`  - "${slugValue}": ${titles.map((t) => `"${t}"`).join(", ")}`);
  }
  process.exit(1);
}

const tiles = (await Promise.all(items.map(tile))).join("\n");
const pageTitle = data.title || "Start Page";
// Simple emoji favicon — zero extra assets, no build dependency.
const favicon =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
      '<text y=".9em" font-size="90">🌟</text></svg>'
  );

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(pageTitle)}</title>
  <meta name="description" content="${esc(data.tagline || pageTitle)}" />
  <link rel="icon" href="${favicon}" />
  <style>
${css}
  </style>
</head>
<body>
  <header>
    <h1>${esc(pageTitle)}</h1>
  </header>
  <main>
    <div class="grid">
${tiles}
    </div>
  </main>
  <footer>
    <p>${items.length} places to explore · edit <code>data/links.json</code>, then run <code>npm run shots</code> &amp; <code>npm run build</code>.</p>
  </footer>
</body>
</html>
`;

await writeFile(join(root, "index.html"), html);
console.log(`Built index.html — ${items.length} links.`);
