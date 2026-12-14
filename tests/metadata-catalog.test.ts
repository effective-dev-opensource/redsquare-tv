import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { batches, enrich, isFresh, MAX_AGE_MS, normalize, parseDuration } from "../scripts/catalog-metadata.mjs";

const now = Date.parse("2026-11-10T10:00:00Z");
const ids = (number: number) => Array.from({ length: number }, (_, index) => `id${String(index).padStart(9, "0")}`);
function entry(id: string) {
  return { id, snippet: { title: "Title", channelTitle: "Channel", publishedAt: "2024-01-02T00:00:00Z", defaultAudioLanguage: "en" }, contentDetails: { duration: "P1DT2H3M4S", regionRestriction: { blocked: ["US"] } }, statistics: { viewCount: "100", likeCount: "2" }, status: { embeddable: true } };
}

test("metadata batches deduplicate and honor 0/1/50/51 boundaries", () => {
  for (const [length, expected] of [[0, []], [1, [1]], [50, [50]], [51, [50, 1]]] as [number, number[]][]) {
    assert.deepEqual(batches(ids(length)).map((batch: string[]) => batch.length), expected);
  }
  assert.equal(batches([ids(1)[0]!, ids(1)[0]!]).flat().length, 1);
  assert.throws(() => batches(["invalid"]), /Invalid video ID/);
});

test("ISO durations include day components and reject missing or malformed values", () => {
  for (const [value, expected] of [["PT1H2M3S", 3723], ["P1DT2H3M4S", 93784], ["PT0S", 0], ["PT1.5S", 1], ["P2D", 172800], ["P", undefined], ["PT", undefined], ["not a duration", undefined], [undefined, undefined]] as const) {
    assert.equal(parseDuration(value), expected);
  }
  assert.deepEqual(normalize(entry(ids(1)[0]!), new Date(now).toISOString()), {
    checkedAt: new Date(now).toISOString(), status: "available", title: "Title", channel: "Channel", durationSeconds: 93784,
    publishedAt: "2024-01-02T00:00:00Z", viewCount: 100, likeCount: 2, audioLanguage: "en", embeddable: true, regionRestriction: { blocked: ["US"] },
  });
  assert.equal(normalize({ id: ids(1)[0]!, statistics: { viewCount: "not-a-count" } }, new Date(now).toISOString()).viewCount, undefined);
});

test("dry-run performs no network or writes; fresh skip and stale boundary are exact", async () => {
  const [first, second] = ids(2);
  const fresh = { checkedAt: new Date(now - MAX_AGE_MS + 1).toISOString(), status: "not-returned" };
  const stale = { checkedAt: new Date(now - MAX_AGE_MS).toISOString(), status: "available" };
  assert.equal(isFresh(fresh, now), true);
  assert.equal(isFresh(stale, now), false);
  assert.equal(isFresh({ checkedAt: new Date(now + 1).toISOString() }, now), false);
  const result = await enrich([first!, second!], { [first!]: fresh, [second!]: stale }, {
    now, dryRun: true, fetcher: () => { throw new Error("Network forbidden"); }, persist: () => { throw new Error("Write forbidden"); },
  });
  assert.equal(result.fresh, 1);
  assert.equal(result.pending, 1);
  assert.equal(result.requests, 1);
});

test("HTTP batch successes survive interruption and resume skips them; missing IDs stay not-returned", async (t) => {
  let requestCount = 0;
  let fail = true;
  const server = createServer((request, response) => {
    requestCount++;
    const url = new URL(request.url!, "http://localhost");
    assert.equal(url.searchParams.get("key"), "fake-local-test-key");
    assert.equal(url.searchParams.get("part"), "contentDetails,snippet,statistics,status");
    if (fail && requestCount === 2) { response.writeHead(403).end("Never expose response body"); return; }
    const requested = url.searchParams.get("id")!.split(",");
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({ items: requested.filter((id) => id !== ids(1)[0]).map(entry) }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const endpoint = `http://127.0.0.1:${address.port}/videos`;
  let saved: Record<string, unknown> = {};
  const options = { now, endpoint, key: "fake-local-test-key", concurrency: 1, persist: async (cache: Record<string, unknown>) => { saved = cache; } };
  await assert.rejects(enrich(ids(51), {}, options), /HTTP 403/);
  assert.equal(requestCount, 2);
  assert.equal(Object.keys(saved).length, 50);
  assert.equal((saved[ids(1)[0]!] as { status: string }).status, "not-returned");
  fail = false;
  const result = await enrich(ids(51), saved, options);
  assert.equal(requestCount, 3);
  assert.equal(result.fresh, 50);
  assert.equal(Object.keys(result.cache).length, 51);
});

test("transient HTTP failures retry finitely; auth failures stop without retry or secret text", async () => {
  let requests = 0;
  const slept: number[] = [];
  const result = await enrich(ids(1), {}, {
    now, key: "secret-never-printed", concurrency: 1,
    fetcher: async () => { requests++; return requests < 3 ? new Response("private body", { status: 503 }) : Response.json({ items: [entry(ids(1)[0]!)] }); },
    sleep: async (milliseconds: number) => { slept.push(milliseconds); },
  });
  assert.ok("completedRequests" in result);
  assert.equal(result.completedRequests, 1);
  assert.equal(requests, 3);
  assert.deepEqual(slept, [500, 1000]);
  requests = 0;
  await assert.rejects(enrich(ids(1), {}, {
    now, key: "secret-never-printed", concurrency: 1,
    fetcher: async () => { requests++; return new Response("secret-never-printed", { status: 403 }); },
  }), (error: Error) => /HTTP 403/.test(error.message) && !error.message.includes("secret-never-printed"));
  assert.equal(requests, 1);
  requests = 0;
  await assert.rejects(enrich(ids(1), {}, { now, key: "key", fetcher: async () => { requests++; throw new Error("https://host?key=secret"); }, sleep: async () => {} }), /transport failed/);
  assert.equal(requests, 3);
});

test("stale metadata is purged before refresh failure and concurrent batches do not lose successes", async () => {
  const selected = ids(51);
  let saved: Record<string, unknown> = {};
  const result = await enrich(selected, { [selected[0]!]: { status: "available", checkedAt: "2000-01-01T00:00:00Z" } }, {
    now, key: "test", concurrency: 2,
    fetcher: async (url: URL) => Response.json({ items: url.searchParams.get("id")!.split(",").map(entry) }),
    persist: async (cache: Record<string, unknown>) => { saved = cache; },
  });
  assert.equal(Object.keys(saved).length, 51);
  assert.equal(Object.keys(result.cache).length, 51);
  await assert.rejects(enrich(selected, saved, { now: now + MAX_AGE_MS, key: "test", concurrency: 1,
    fetcher: async () => new Response("private", { status: 403 }), persist: async (cache: Record<string, unknown>) => { saved = cache; },
  }), /HTTP 403/);
  assert.equal(Object.keys(saved).length, 0);
});
