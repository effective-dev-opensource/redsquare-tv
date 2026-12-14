import assert from "node:assert/strict";
import test from "node:test";
import { categories, collections, videos } from "../src/data/catalog.ts";
import type { Video } from "../src/data/catalog.ts";
import {
  filterVideos,
  formatDuration,
  getCategory,
  getCollection,
  getCollectionVideos,
  getVideo,
  validateCatalog,
  readFilters,
  shuffleVideos,
  getSubtopics,
} from "../src/lib/catalog.ts";

function fixture(overrides: Partial<Video> = {}): Video {
  return { ...structuredClone(videos[0]!), ...overrides };
}

test("the editable catalog has four categories, 12–20 unique materials and complete references", () => {
  assert.deepEqual(validateCatalog(), []);
  assert.deepEqual(categories.map(({ id }) => id), ["engineering", "space", "science", "films"]);
  assert.ok(videos.length >= 12 && videos.length <= 20);
  for (const { id } of categories) assert.ok(videos.filter((video) => video.category === id).length >= 2);
  assert.ok(videos.filter((video) => video.audioLanguage === "ru").length >= 3);
  assert.ok(videos.filter((video) => video.audioLanguage === "en").length >= 3);
  assert.ok(videos.some((video) => (video.durationSeconds ?? 0) > 3600));
  assert.equal(getVideo("alphago")?.videoId, "WXuK6gekU1Y");
  assert.equal(getVideo("the-thinking-game")?.videoId, "d95J8yzvjbQ");
});

test("filters AND category, original audio language, query and strict long duration", () => {
  const items = [
    fixture({ id: "match", category: "space", audioLanguage: "ru", tags: ["спектр"], durationSeconds: 3601 }),
    fixture({ id: "wrong-category", category: "science", audioLanguage: "ru", tags: ["спектр"], durationSeconds: 5000 }),
    fixture({ id: "wrong-language", category: "space", audioLanguage: "en", tags: ["спектр"], durationSeconds: 5000 }),
    fixture({ id: "exactly-hour", category: "space", audioLanguage: "ru", tags: ["спектр"], durationSeconds: 3600 }),
    fixture({ id: "unknown-duration", category: "space", audioLanguage: "ru", tags: ["спектр"], durationSeconds: undefined }),
    fixture({ id: "wrong-query", category: "space", audioLanguage: "ru", tags: ["орбита"], durationSeconds: 5000 }),
  ];
  assert.deepEqual(filterVideos(items, { category: "space", language: "ru", query: "  СПЕКТР ", longOnly: true }).map(({ id }) => id), ["match"]);
  assert.deepEqual(filterVideos(items, { category: "films", language: "ru" }), []);
  assert.equal(filterVideos(items, { category: "space", language: "ru" }).length, 4);
});

test("filters preserve editorial order without mutating the input", () => {
  const items = [fixture({ id: "later", audioLanguage: "en" }), fixture({ id: "first", audioLanguage: "en" })];
  const before = structuredClone(items);
  assert.deepEqual(filterVideos(items, { language: "en" }).map(({ id }) => id), ["later", "first"]);
  assert.deepEqual(filterVideos(items, {}), items);
  assert.deepEqual(filterVideos(items, { query: " \n " }), items);
  assert.deepEqual(items, before);
});

test("search matches Russian title, original title, channel, summary and tags independently", () => {
  const item = fixture({ titleRu: "Русский заголовок", originalTitle: "Distinct Original", channel: "Publisher Name", summaryRu: "Описание гравитации", tags: ["РедкийТег"], whyRu: "Not searchable editorial reason" });
  for (const query of ["ЗАГОЛОВОК", "distinct original", "publisher", "ГРАВИТАЦИИ", "редкийтег"]) {
    assert.deepEqual(filterVideos([item], { query }), [item], query);
  }
  assert.deepEqual(filterVideos([item], { query: "Not searchable editorial reason" }), []);
  assert.deepEqual(filterVideos([item], { query: "no match exists" }), []);
});

test("unknown language stays distinct from Russian and English", () => {
  const unknown = fixture({ audioLanguage: "unknown" });
  assert.deepEqual(filterVideos([unknown], { language: "unknown" }), [unknown]);
  assert.deepEqual(filterVideos([unknown], { language: "en" }), []);
  assert.deepEqual(filterVideos([unknown], { language: "ru" }), []);
});

test("lookups return actual entries and undefined for missing identifiers", () => {
  assert.equal(getVideo(videos[0]!.id), videos[0]);
  assert.equal(getCategory(categories[0]!.id), categories[0]);
  assert.equal(getCollection(collections[0]!.slug), collections[0]);
  for (const id of ["", "missing", "__proto__", "constructor"]) {
    assert.equal(getVideo(id), undefined);
    assert.equal(getCategory(id), undefined);
    assert.equal(getCollection(id), undefined);
  }
});

test("collection lookup preserves exact editorial ID order, including repeated requested IDs", () => {
  const ids = [videos[3]!.id, videos[0]!.id, videos[3]!.id, videos[2]!.id];
  const collection = { slug: "test-order", titleRu: "Порядок", descriptionRu: "Проверка", videoIds: ids };
  assert.deepEqual(getCollectionVideos(collection).map(({ id }) => id), ids);
  assert.deepEqual(getCollectionVideos({ ...collection, videoIds: [] }), []);
  assert.deepEqual(getCollectionVideos({ ...collection, videoIds: ["missing", videos[0]!.id] }), [videos[0]]);
  for (const actual of collections) assert.deepEqual(getCollectionVideos(actual).map(({ id }) => id), actual.videoIds);
});

test("duration formatting handles minute/hour boundaries and invalid inputs", () => {
  const cases: [number | undefined, string][] = [
    [undefined, "—"], [NaN, "—"], [Infinity, "—"], [-1, "—"],
    [0, "0:00"], [5, "0:05"], [59.9, "0:59"], [60, "1:00"], [3599, "59:59"],
    [3600, "1:00:00"], [3601, "1:00:01"], [3665, "1:01:05"], [360000, "100:00:00"],
  ];
  for (const [seconds, expected] of cases) assert.equal(formatDuration(seconds), expected);
});

test("validation reports duplicate internal and provider IDs without changing availability", () => {
  const before = structuredClone(videos);
  videos.push(structuredClone(videos[0]!));
  try {
    const errors = validateCatalog();
    assert.ok(errors.some((error) => error.startsWith("Duplicate video ID:")));
    assert.ok(errors.some((error) => error.startsWith("Duplicate YouTube ID:")));
  } finally {
    videos.pop();
  }
  assert.deepEqual(videos, before);
});

test("validation catches missing collection references and duplicate editorial IDs", () => {
  const collection = { slug: "invalid-reference", titleRu: "Проверка", descriptionRu: "Проверка", videoIds: ["missing", videos[0]!.id, videos[0]!.id] };
  collections.push(collection);
  try {
    const errors = validateCatalog();
    assert.ok(errors.some((error) => error.startsWith("Unknown video in invalid-reference:")));
    assert.ok(errors.some((error) => error.startsWith("Duplicate video in invalid-reference:")));
  } finally {
    collections.pop();
  }
});

test("validation rejects invalid fields, duration, source and unsupported evidence labels", () => {
  const item = videos[0]!;
  const before = structuredClone(item);
  try {
    Object.assign(item, {
      titleRu: " ", category: "missing", durationSeconds: -1, sourceUrl: "https://example.org",
      subtitles: { status: "verified", languages: ["ru"] },
      provenance: { origin: "manual", evidenceUrls: [], checkedAt: "bad", notes: "" },
      availability: { status: "pretend-verified", checkedAt: "bad", evidence: "" },
    });
    const errors = validateCatalog();
    for (const prefix of ["Unknown category", "Invalid video fields", "Invalid duration", "Source URL mismatch", "Invalid subtitle evidence", "Invalid provenance", "Invalid availability evidence"]) {
      assert.ok(errors.some((error) => error.startsWith(prefix)), prefix);
    }
  } finally {
    Object.assign(item, before);
  }
});

test("validation accepts honest metadata-only and unavailable entries without upgrading them", () => {
  const item = videos[0]!;
  const before = structuredClone(item);
  try {
    for (const status of ["metadata-only", "unavailable"] as const) {
      item.availability = { status, checkedAt: "2026-11-06", evidence: "Observed test state" };
      item.subtitles = { status: "unknown", languages: [] };
      item.audioLanguage = "unknown";
      delete item.durationSeconds;
      assert.deepEqual(validateCatalog(), []);
      assert.equal(item.availability.status, status);
    }
  } finally {
    Object.assign(item, before);
  }
});

test("validation catches duplicate categories and collection slugs", () => {
  categories.push(structuredClone(categories[0]!));
  collections.push(structuredClone(collections[0]!));
  try {
    const errors = validateCatalog();
    assert.ok(errors.some((error) => error.startsWith("Duplicate category:")));
    assert.ok(errors.some((error) => error.startsWith("Duplicate collection:")));
  } finally {
    categories.pop();
    collections.pop();
  }
});

test("unknown subtitles cannot carry claimed known language tracks", () => {
  const item = videos[0]!;
  const before = structuredClone(item.subtitles);
  try {
    item.subtitles = { status: "unknown", languages: ["ru"] };
    assert.ok(validateCatalog().some((error) => error.startsWith("Invalid subtitle evidence:")));
  } finally {
    item.subtitles = before;
  }
});

test("URL filters combine exact subtopics with category, audio and search", () => {
  const items = [
    fixture({ id: "match", category: "space", audioLanguage: "ru", tags: ["орбита"], titleRu: "Луна" }),
    fixture({ id: "other-tag", category: "space", audioLanguage: "ru", tags: ["орбитальный полёт"], titleRu: "Луна" }),
    fixture({ id: "other-language", category: "space", audioLanguage: "en", tags: ["орбита"], titleRu: "Луна" }),
  ];
  const params = new URLSearchParams("category=space&lang=ru&tag=%D0%BE%D1%80%D0%B1%D0%B8%D1%82%D0%B0&q=%D0%9B%D1%83%D0%BD%D0%B0");
  const { category, lang, query, tag } = readFilters(Object.fromEntries(params));
  assert.deepEqual(filterVideos(items, { category, language: lang, query, tag }).map(({ id }) => id), ["match"]);
  assert.deepEqual(filterVideos(items, { tag: "unknown" }), []);
  assert.deepEqual(readFilters({ lang: "invalid", category: "invalid", q: ["ignored"], tag: ["ignored"] }), { lang: undefined, category: undefined, query: "", tag: undefined });
});

test("subtopic counts count materials rather than repeated tags", () => {
  const items = [fixture({ tags: ["космос", "космос", "Луна"] }), fixture({ tags: ["космос"] })];
  assert.deepEqual(getSubtopics(items), [{ tag: "космос", count: 2 }, { tag: "Луна", count: 1 }]);
});

test("shuffle preserves the catalog, changes order and handles short lists", () => {
  const items = [fixture({ id: "a" }), fixture({ id: "b" }), fixture({ id: "c" })];
  const before = structuredClone(items);
  assert.deepEqual(shuffleVideos(items, () => 0).map(({ id }) => id), ["b", "c", "a"]);
  assert.deepEqual(shuffleVideos(items, () => 0.999).map(({ id }) => id), ["a", "b", "c"]);
  assert.deepEqual(items, before);
  assert.deepEqual(shuffleVideos([]), []);
  assert.deepEqual(shuffleVideos([items[0]!]), [items[0]]);
});
