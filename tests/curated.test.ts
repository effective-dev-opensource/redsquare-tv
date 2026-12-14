import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getCard, getDetail, getRelated, queryCatalog } from "../src/lib/catalog-query.ts";

const curated = JSON.parse(readFileSync("data/ru-curated.json", "utf8")) as { videos: { id: string; title: string; subject: string; channelId: string; categoryIds: string[] }[] };

test("all curated Russian videos are in the catalog with their subjects mapped to categories", () => {
  assert.equal(curated.videos.length, 376);
  for (const video of curated.videos) {
    const card = getCard(video.id)!;
    assert.ok(card, video.id);
    assert.equal(card.source, "ru-curated");
    assert.equal(card.audioLanguage, "ru");
    assert.deepEqual([...card.categoryIds].sort(), [...video.categoryIds].sort());
    if (card.categoryIds.includes("space")) assert.ok(card.categoryIds.includes("science"), "space stays inside science");
  }
});

test("curated details carry YouTube stats and at most 3 comments, no HN mentions", async () => {
  for (const video of curated.videos) {
    const detail = (await getDetail(video.id))!;
    assert.equal(detail.mentions.length, 0);
    assert.ok(detail.curated && detail.curated.comments.length <= 3);
    assert.ok(typeof detail.curated.viewCount === "number" && detail.curated.viewCount > 0, `${video.id} has YouTube views`);
  }
});

test("curated related videos share the subject, same channel first", async () => {
  const video = curated.videos.find((item) => curated.videos.filter((other) => other.channelId === item.channelId).length > 3)!;
  const related = await getRelated(video.id);
  assert.ok(related.length > 0);
  const subjectIds = new Set(curated.videos.filter((item) => item.subject === video.subject).map((item) => item.id));
  assert.ok(related.every((card) => subjectIds.has(card.id)));
  assert.equal(curated.videos.find((item) => item.id === related[0]!.id)!.channelId, video.channelId);
});

test("search finds curated videos by Russian words", () => {
  const word = curated.videos[0]!.title.split(/\s+/).find((part) => /[а-яё]{5,}/i.test(part))!;
  assert.ok(queryCatalog({ view: "search", query: word, seed: "s", offset: 0, limit: 36 }).cards.length > 0, word);
});
