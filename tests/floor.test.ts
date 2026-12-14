import test from "node:test";
import assert from "node:assert/strict";
import type { QueryCard } from "../src/lib/catalog-types.ts";
import { balanceRussianFeed } from "../src/lib/russian-floor.ts";

type Item = { id: number; ru: boolean };
const isRu = (item: Item) => item.ru;
const seeds = ["alpha", "beta-2", "gen_123", "zzz"];
const make = (total: number, russian: number): Item[] => Array.from({ length: total }, (_, id) => ({ id, ru: id >= total - russian }));
const inputs = [make(3700, 518), make(1200, 36), make(500, 500), make(500, 0), make(1000, 15), make(10, 3)];

test("every 32-card block is half Russian while both pools have at least 16 remaining", () => {
  for (const input of inputs) for (const seed of seeds) {
    const result = balanceRussianFeed(input, isRu, seed);
    let ru = input.filter(isRu).length;
    let other = input.length - ru;
    for (let offset = 0; offset < result.length; offset += 32) {
      const block = result.slice(offset, offset + 32);
      const count = block.filter(isRu).length;
      if (ru >= 16 && other >= 16) assert.equal(count, 16);
      ru -= count; other -= block.length - count;
    }
  }
});
test("balanced pairs prevent long same-language runs while both pools remain", () => {
  const out = balanceRussianFeed(make(320, 160), isRu, "pairs");
  for (let index = 0; index < out.length; index += 2) assert.notEqual(out[index].ru, out[index + 1].ru);
});
test("all inputs remain complete permutations with no duplicate IDs", () => {
  for (const input of inputs) for (const seed of seeds) {
    const result = balanceRussianFeed(input, isRu, seed);
    assert.equal(new Set(result.map((item) => item.id)).size, input.length);
    assert.deepEqual(result.map((item) => item.id).sort((a, b) => a - b), input.map((item) => item.id));
  }
});
test("relative weighted order within both language pools is preserved", () => {
  for (const input of inputs) for (const seed of seeds) {
    const out = balanceRussianFeed(input, isRu, seed);
    for (const ru of [true, false]) assert.deepEqual(out.filter((item) => item.ru === ru), input.filter((item) => item.ru === ru));
  }
});
test("same seed reproduces order; different seeds change pair positions", () => {
  const input = make(320, 160);
  assert.deepEqual(balanceRussianFeed(input, isRu, "a"), balanceRussianFeed(input, isRu, "a"));
  assert.notDeepEqual(balanceRussianFeed(input, isRu, "a"), balanceRussianFeed(input, isRu, "b"));
});
test("36-card offset paging has no gaps despite balancing in 32-card blocks", () => {
  const input = make(3700, 1200); const out = balanceRussianFeed(input, isRu, "paging");
  const paged: Item[] = [];
  for (let offset = 0; offset < out.length; offset += 36) paged.push(...out.slice(offset, offset + 36));
  assert.deepEqual(paged, out); assert.equal(new Set(paged.map((item) => item.id)).size, input.length);
});
test("a scarce Russian pool is exhausted without dropping the remaining English items", () => {
  const out = balanceRussianFeed(make(100, 3), isRu, "scarce");
  assert.equal(out.slice(0, 6).filter(isRu).length, 3); assert.ok(out.slice(6).every((item) => !item.ru));
});
test("a scarce other-language pool is exhausted without dropping Russian items", () => {
  const out = balanceRussianFeed(make(100, 97), isRu, "scarce");
  assert.equal(out.slice(0, 6).filter(isRu).length, 3); assert.ok(out.slice(6).every(isRu));
});
test("single-language inputs stay unchanged", () => {
  for (const ru of [0, 100]) { const input = make(100, ru); assert.deepEqual(balanceRussianFeed(input, isRu, "one"), input); }
});
test("empty, single-card and odd-length inputs stay complete", () => {
  for (const size of [0, 1, 3, 31, 33]) {
    const input = make(size, Math.floor(size / 2)); const out = balanceRussianFeed(input, isRu, "odd");
    assert.equal(out.length, size); assert.equal(new Set(out.map((item) => item.id)).size, size);
  }
});
test("4,000-item mixing stays below 50 ms per pass", () => {
  const input = make(4000, 1400); const start = performance.now();
  for (let index = 0; index < 20; index++) balanceRussianFeed(input, isRu, `speed-${index}`);
  assert.ok((performance.now() - start) / 20 < 50);
});
test("real feeds balance the approved Russian proxy and preserve every card", async () => {
  const { queryCatalog } = await import("../src/lib/catalog-query.ts");
  for (const seed of seeds) for (const category of [undefined, "engineering", "space", "science", "films"] as const) {
    const all: QueryCard[] = []; let offset: number | null = 0;
    while (offset !== null) {
      const page = queryCatalog({ view: "feed", category, seed, offset }); all.push(...page.cards); offset = page.nextOffset;
    }
    assert.equal(new Set(all.map((card) => card.id)).size, all.length);
    assert.equal(all.length, queryCatalog({ view: "feed", category, seed, offset: 0 }).total);
    const eligible = (card: typeof all[number]) => card.audioLanguage === "ru" || card.languageSelectionBasis === "title-cyrillic";
    let ru = all.filter(eligible).length; let other = all.length - ru;
    for (let start = 0; start < all.length; start += 32) {
      const block = all.slice(start, start + 32); const count = block.filter(eligible).length;
      if (ru >= 16 && other >= 16) assert.equal(count, 16, `${category}/${seed}/${start}`);
      ru -= count; other -= block.length - count;
    }
  }
});
