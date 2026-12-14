import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { queryCatalog, validateQuery, snapshot, getCard, getDetail, getRelated, tokenize, resolveLegacyId } from "../src/lib/catalog-query.ts";
import type { Card, CatalogQuery } from "../src/lib/catalog-types.ts";
import { isValidPlayback, resolvePlayback } from "../src/lib/playback.ts";
const cards: Card[] = JSON.parse(readFileSync("src/data/generated/hackertube/cards.json", "utf8"));
const query = (overrides: Partial<CatalogQuery> = {}): CatalogQuery => ({ view: "feed", seed: "test-generation", offset: 0, ...overrides });

const manifest = JSON.parse(readFileSync("data/hackertube/manifest.json", "utf8"));
test("the complete union and overlapping memberships remain available before metadata filtering", () => {
  assert.equal(manifest.counts.selected, 3340);
  assert.equal(cards.length, manifest.catalog.total);
  for (const category of ["engineering", "space", "science", "films"] as const) {
    assert.equal(queryCatalog(query({ category })).total, manifest.catalog.categories[category]);
  }
  const space = cards.filter((card) => card.categoryIds.includes("space"));
  assert.ok(space.every((card) => card.categoryIds.includes("science")));
  assert.equal(new Set(cards.map((card) => card.id)).size, cards.length);
});

test("a frozen feed enumerates every record once, including watched ones, in seed order", () => {
  const ids: string[] = [];
  let offset: number | null = 0;
  while (offset !== null) {
    const batch = queryCatalog(query({ offset }));
    assert.equal(batch.total, cards.length);
    assert.equal(batch.snapshot, snapshot);
    ids.push(...batch.cards.map((card) => card.id));
    offset = batch.nextOffset;
  }
  assert.equal(ids.length, cards.length);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(queryCatalog(query()).cards.map((card) => card.id), ids.slice(0, 36));
  assert.notDeepEqual(queryCatalog(query({ seed: "other" })).cards.map((card) => card.id), queryCatalog(query()).cards.map((card) => card.id));
});

test("films are exactly the reviewed film list, with valid playback and stable catalog IDs", () => {
  const data = JSON.parse(readFileSync("data/films.json", "utf8")) as { films: { id: string; descriptionRu?: string }[]; removed: { id: string }[] };
  const films = queryCatalog(query({ category: "films", limit: 36 })).cards;
  assert.deepEqual(films.map((card) => card.id).sort(), data.films.map((film) => film.id).sort());
  for (const id of ["4Q7FTjhvZ7Y", "WXuK6gekU1Y", "YCjNT9qGjh4"]) assert.ok(films.some((card) => card.id === id), `catalog film ${id} keeps its ID`);
  assert.deepEqual(data.removed.map((row) => row.id), ["JQymn5flcek"]);
  assert.equal(getCard("JQymn5flcek"), undefined);
  for (const card of films) {
    assert.ok(isValidPlayback(resolvePlayback(card)), card.id);
    if (card.playback) assert.ok(isValidPlayback(card.playback), card.id);
    assert.ok(card.durationSeconds! >= 45 * 60, `${card.id} is full length`);
    assert.ok(["ru", "en"].includes(card.audioLanguage!), card.id);
    assert.equal(card.source, "film");
  }
  assert.ok(data.films.filter((film) => film.id !== "YCjNT9qGjh4").every((film) => film.descriptionRu && film.descriptionRu.length > 80), "films have Russian descriptions");
  const scores = cards.filter((card) => !card.source).map((card) => card.score).sort((a, b) => a - b);
  const median = scores[Math.floor(scores.length / 2)];
  for (const card of films.filter((film) => film.id.startsWith("film-"))) assert.equal(card.score, median, `${card.id} uses the catalog median score`);
});

test("the removed History view and client watched payloads are rejected or ignored", () => {
  assert.throws(() => validateQuery({ view: "history", seed: "s", offset: 0 }));
  assert.equal(Object.hasOwn(validateQuery({ view: "feed", seed: "s", offset: 0, watched: { abcdefghijk: 1 } }), "watched"), false);
});

test("search indexes the whole catalog beyond the first feed batch", () => {
  const firstIds = new Set(queryCatalog(query()).cards.map((card) => card.id));
  const index = JSON.parse(readFileSync("src/data/generated/hackertube/search-index.json", "utf8"));
  const posting = Object.entries(index.postings as Record<string, [string, number][]>).find(([token, entries]) => token.length > 3 && entries.length === 1 && !firstIds.has(entries[0][0]));
  assert.ok(posting);
  const [token, [[id]]] = posting;
  const result = queryCatalog(query({ view: "search", query: token }));
  assert.ok(result.cards.some((card) => card.id === id));
  assert.equal(queryCatalog(query({ view: "search", query: "zzzzunknownqueryzzzz" })).total, 0);
  assert.equal(queryCatalog(query({ view: "search", query: "" })).total, cards.length);
  assert.ok(queryCatalog(query({ view: "search", query: "космос" })).total > 0);
  assert.ok(queryCatalog(query({ view: "search", query: "space" })).total > 0);
  assert.deepEqual(tokenize("Ёж ёж C++ C#"), ["еж", "c++", "c#"]);
});

test("details have only local related targets", async () => {
  for (const id of [cards[0].id, "WXuK6gekU1Y"]) {
    const detail = await getDetail(id);
    assert.ok(detail);
    assert.ok(detail.relatedIds.every((target) => getCard(target)));
    assert.ok((await getRelated(id)).length <= 20);
  }
  assert.equal(await getDetail("not-an-id"), undefined);
  assert.equal(getCard("not-an-id"), undefined);
  assert.equal(resolveLegacyId("alphago"), "WXuK6gekU1Y");
  assert.equal(resolveLegacyId("missing-legacy"), undefined);
});

test("query boundary rejects malformed views, seeds, offsets, categories and unbounded data", () => {
  assert.equal(validateQuery(query()).view, "feed");
  for (const change of [
    { view: "admin" }, { category: "any" }, { seed: "../../file" }, { offset: -1 }, { offset: cards.length + 1 },
    { offset: 0.1 }, { limit: 37 }, { query: "x".repeat(201) }, { snapshot: "x".repeat(129) },
  ]) assert.throws(() => validateQuery({ ...query(), ...change }));
});
