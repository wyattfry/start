import { test } from "node:test";
import assert from "node:assert/strict";
import {
  slug,
  flatten,
  validateData,
  findDuplicateSlugs,
  hslToRgb,
  relativeLuminance,
  contrastRatio,
  readableTextColor,
} from "../src/lib.mjs";

test("slug: lowercases, replaces non-alphanumerics, trims dashes", () => {
  assert.equal(slug("Scratch"), "scratch");
  assert.equal(slug("Griffpatch (YouTube)"), "griffpatch-youtube");
  assert.equal(slug("  Quick, Draw!  "), "quick-draw");
  assert.equal(slug("Kids' Club"), "kids-club");
});

test("flatten: tags each item with its category name and emoji", () => {
  const data = {
    title: "Test",
    categories: [
      { name: "A", emoji: "🅰️", items: [{ title: "One", url: "https://example.com/1" }] },
      { name: "B", emoji: "🅱️", items: [{ title: "Two", url: "https://example.com/2" }] },
    ],
  };
  const items = flatten(data);
  assert.equal(items.length, 2);
  assert.equal(items[0].category, "A");
  assert.equal(items[0].categoryEmoji, "🅰️");
  assert.equal(items[1].category, "B");
});

test("validateData: accepts well-formed data", () => {
  const data = {
    title: "Kids Start Page",
    categories: [
      { name: "Math", emoji: "🔢", items: [{ title: "X", url: "https://example.com/" }] },
    ],
  };
  assert.deepEqual(validateData(data), []);
});

test("validateData: rejects missing/invalid title", () => {
  const errors = validateData({ categories: [] });
  assert.ok(errors.some((e) => e.includes('"title"')));
});

test("validateData: rejects non-array categories", () => {
  const errors = validateData({ title: "T", categories: "nope" });
  assert.ok(errors.some((e) => e.includes('"categories"')));
});

test("validateData: rejects items missing title/url", () => {
  const data = {
    title: "T",
    categories: [{ name: "Cat", items: [{ title: "" }, { title: "Ok", url: "not-a-url" }] }],
  };
  const errors = validateData(data);
  assert.ok(errors.some((e) => e.includes('"title" must be a non-empty string')));
  assert.ok(errors.some((e) => e.includes('"url" must be a non-empty string')));
  assert.ok(errors.some((e) => e.includes("not a valid absolute URL")));
});

test("findDuplicateSlugs: flags titles that normalize to the same slug", () => {
  const items = [{ title: "Quick Draw!" }, { title: "Quick, Draw" }, { title: "Unique" }];
  const dupes = findDuplicateSlugs(items);
  assert.equal(dupes.length, 1);
  assert.equal(dupes[0].slugValue, "quick-draw");
  assert.deepEqual(dupes[0].titles.sort(), ["Quick Draw!", "Quick, Draw"].sort());
});

test("findDuplicateSlugs: empty when all slugs are unique", () => {
  assert.deepEqual(findDuplicateSlugs([{ title: "One" }, { title: "Two" }]), []);
});

test("hslToRgb: pure black and white round-trip", () => {
  assert.deepEqual(hslToRgb(0, 0, 0), [0, 0, 0]);
  assert.deepEqual(hslToRgb(0, 0, 100), [255, 255, 255]);
});

test("contrastRatio: white vs black is the maximum 21:1", () => {
  const ratio = contrastRatio(relativeLuminance([255, 255, 255]), relativeLuminance([0, 0, 0]));
  assert.ok(Math.abs(ratio - 21) < 0.01);
});

test("readableTextColor: picks black on light backgrounds, white on dark", () => {
  assert.equal(readableTextColor(60, 65, 85), "black"); // pale yellow
  assert.equal(readableTextColor(240, 65, 20), "white"); // dark blue
});
