import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getCard, getRelated, queryCatalog } from "../src/lib/catalog-query.ts";
import type { Card } from "../src/lib/catalog-types.ts";

const cards: Card[] = JSON.parse(readFileSync("src/data/generated/hackertube/cards.json", "utf8"));
const swaps = JSON.parse(readFileSync("data/ru-swaps.json", "utf8")) as { swaps: { id: string; ruVideoId: string; ruTitle: string; originalTitle: string; ruChannel: string }[]; skipped: { id: string }[] };
const decisions = JSON.parse(readFileSync("data/ru-swap-decisions.json", "utf8")) as { pairs: Record<string, { keep: boolean }> };

test("every reviewed dub swaps only the playback target and title, keeping the stable ID and HN data", () => {
  assert.ok(swaps.swaps.length >= 130);
  for (const swap of swaps.swaps) {
    const card = getCard(swap.id)!;
    assert.ok(card, swap.id);
    assert.equal(card.id, swap.id);
    assert.deepEqual(card.playback, { provider: "youtube", videoId: swap.ruVideoId });
    assert.equal(card.title, swap.ruTitle);
    assert.equal(card.originalTitle, swap.originalTitle);
    assert.equal(card.audioLanguage, "ru");
    assert.equal(card.translation?.channel, swap.ruChannel);
    assert.ok(card.recommenders + card.citations > 0, `${swap.id} keeps its HN signal`);
  }
});

test("rejected, low-confidence and same-ID pairs are never swapped", () => {
  const swapped = new Set(swaps.swaps.map((swap) => swap.id));
  for (const [id, decision] of Object.entries(decisions.pairs)) if (!decision.keep) assert.ok(!swapped.has(id), id);
  for (const skipped of swaps.skipped) assert.equal(cards.find((card) => card.id === skipped.id)?.translation, undefined);
});

test("search finds a dub by its Russian and its English title", () => {
  const swap = swaps.swaps.find((item) => item.ruChannel === "Vert Dider")!;
  const english = swap.originalTitle.split(/\s+/).filter((word) => word.length > 5)[0]!;
  const russian = swap.ruTitle.split(/\s+/).filter((word) => /[а-я]{6,}/i.test(word))[0]!;
  for (const word of [english, russian]) assert.ok(queryCatalog({ view: "search", query: word, seed: "s", offset: 0, limit: 36 }).total > 0, word);
});

test("related videos of a dub still come from its HackerTube co-recommendations", async () => {
  const related = await getRelated(swaps.swaps[0]!.id);
  assert.ok(related.length > 0);
});

