// Shared helpers for the build + screenshot scripts.
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Stable filename-safe id for a link, used for its screenshot file.
export function slug(title) {
  return String(title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Flatten categories into a single list, tagging each item with its category.
export function flatten(data) {
  return data.categories.flatMap((cat) =>
    cat.items.map((item) => ({ ...item, category: cat.name, categoryEmoji: cat.emoji }))
  );
}

// Validate the shape of data/links.json. Returns an array of human-readable
// error strings (empty when the data is valid). Kept permissive about extra
// fields — only checks what build.mjs actually relies on.
export function validateData(data) {
  const errors = [];

  if (data === null || typeof data !== "object") {
    return ["root value must be an object"];
  }
  if (typeof data.title !== "string" || data.title.trim() === "") {
    errors.push('"title" must be a non-empty string');
  }
  if (!Array.isArray(data.categories)) {
    errors.push('"categories" must be an array');
    return errors;
  }

  data.categories.forEach((cat, ci) => {
    const label = `categories[${ci}]${cat && cat.name ? ` ("${cat.name}")` : ""}`;
    if (typeof cat.name !== "string" || cat.name.trim() === "") {
      errors.push(`${label}: "name" must be a non-empty string`);
    }
    if (!Array.isArray(cat.items)) {
      errors.push(`${label}: "items" must be an array`);
      return;
    }
    cat.items.forEach((item, ii) => {
      const itemLabel = `${label}.items[${ii}]${item && item.title ? ` ("${item.title}")` : ""}`;
      if (typeof item.title !== "string" || item.title.trim() === "") {
        errors.push(`${itemLabel}: "title" must be a non-empty string`);
      }
      if (typeof item.url !== "string" || item.url.trim() === "") {
        errors.push(`${itemLabel}: "url" must be a non-empty string`);
      } else {
        try {
          new URL(item.url);
        } catch {
          errors.push(`${itemLabel}: "url" ("${item.url}") is not a valid absolute URL`);
        }
      }
    });
  });

  return errors;
}

// Find duplicate screenshot slugs among already-flattened items. Two items
// whose titles normalize to the same slug would silently overwrite each
// other's screenshot file, so build.mjs treats this as a hard error.
// Returns an array of { slugValue, titles } collision descriptors.
export function findDuplicateSlugs(items) {
  const bySlug = new Map();
  for (const item of items) {
    const s = slug(item.title);
    if (!bySlug.has(s)) bySlug.set(s, []);
    bySlug.get(s).push(item.title);
  }
  return [...bySlug.entries()]
    .filter(([, titles]) => titles.length > 1)
    .map(([slugValue, titles]) => ({ slugValue, titles }));
}

// --- Color helpers, shared by build.mjs and its tests --------------------

// Convert an HSL color (h in degrees, s/l in percent) to sRGB [0-255].
export function hslToRgb(h, s, l) {
  s /= 100;
  l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

// WCAG relative luminance of an sRGB color.
export function relativeLuminance([r, g, b]) {
  const [R, G, B] = [r, g, b].map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

// WCAG contrast ratio between two relative luminances (1 to 21).
export function contrastRatio(l1, l2) {
  const [a, b] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (a + 0.05) / (b + 0.05);
}

// Pick whichever of black/white text gives the better WCAG contrast ratio
// against a background HSL color — used for badge text, whose background
// hue varies per category and can't assume a fixed lightness is readable.
export function readableTextColor(h, s, l) {
  const bgLum = relativeLuminance(hslToRgb(h, s, l));
  const whiteContrast = contrastRatio(bgLum, 1);
  const blackContrast = contrastRatio(bgLum, 0);
  return whiteContrast >= blackContrast ? "white" : "black";
}
