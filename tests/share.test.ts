import test from "node:test";
import assert from "node:assert/strict";
import { shareOrCopy, watchUrl } from "../src/lib/share.ts";

const data = { title: "T", url: "https://site.test/watch/abc" };
const abort = () => Object.assign(new Error("x"), { name: "AbortError" });

test("watchUrl handles trailing slash, escaping, never external", () => {
  assert.equal(watchUrl("https://a.test", "abc"), "https://a.test/watch/abc");
  assert.equal(watchUrl("https://a.test/", "abc"), "https://a.test/watch/abc");
  assert.equal(watchUrl("https://a.test//", "a b/c?d"), "https://a.test/watch/a%20b%2Fc%3Fd");
  assert.doesNotMatch(watchUrl("https://a.test", "dQw4w9WgXcQ"), /youtube|rutube|youtu\.be/i);
});

test("uses share when available", async () => {
  const calls: unknown[] = [];
  let copied = 0;
  const r = await shareOrCopy(data, { share: async (d) => { calls.push(d); }, canShare: () => true, writeText: async () => { copied++; } });
  assert.equal(r, "shared");
  assert.deepEqual(calls, [{ title: "T", url: data.url }]);
  assert.equal(copied, 0);
});

test("AbortError is cancelled without copying", async () => {
  let copied = 0;
  const r = await shareOrCopy(data, { share: async () => { throw abort(); }, writeText: async () => { copied++; }, fallbackCopy: () => { copied++; return true; } });
  assert.equal(r, "cancelled");
  assert.equal(copied, 0);
});

test("other share error copies", async () => {
  const texts: string[] = [];
  const r = await shareOrCopy(data, { share: async () => { throw new Error("boom"); }, writeText: async (t) => { texts.push(t); } });
  assert.equal(r, "copied");
  assert.deepEqual(texts, [data.url]);
});

test("no share uses writeText", async () => {
  const texts: string[] = [];
  const r = await shareOrCopy(data, { writeText: async (t) => { texts.push(t); } });
  assert.equal(r, "copied");
  assert.deepEqual(texts, [data.url]);
});

test("writeText rejection uses fallbackCopy", async () => {
  const texts: string[] = [];
  const r = await shareOrCopy(data, { writeText: async () => { throw new Error("denied"); }, fallbackCopy: (t) => { texts.push(t); return true; } });
  assert.equal(r, "copied");
  assert.deepEqual(texts, [data.url]);
});

test("missing writeText uses fallbackCopy", async () => {
  const r = await shareOrCopy(data, { fallbackCopy: () => true });
  assert.equal(r, "copied");
});

test("everything failing returns failed", async () => {
  assert.equal(await shareOrCopy(data, { writeText: async () => { throw new Error("x"); }, fallbackCopy: () => false }), "failed");
  assert.equal(await shareOrCopy(data, { writeText: async () => { throw new Error("x"); }, fallbackCopy: () => { throw new Error("y"); } }), "failed");
  assert.equal(await shareOrCopy(data, {}), "failed");
});

test("canShare false copies instead of sharing", async () => {
  let shared = 0;
  const texts: string[] = [];
  const r = await shareOrCopy(data, { share: async () => { shared++; }, canShare: () => false, writeText: async (t) => { texts.push(t); } });
  assert.equal(r, "copied");
  assert.equal(shared, 0);
  assert.deepEqual(texts, [data.url]);
});
