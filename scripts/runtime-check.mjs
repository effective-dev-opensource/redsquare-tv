import assert from "node:assert/strict";
import { readFile, writeFile, readdir, stat, mkdir } from "node:fs/promises";
import { loadEnvFile } from "node:process";
import { join } from "node:path";
try { loadEnvFile(".env.local"); } catch (error) { if (error.code !== "ENOENT") throw new Error("Local environment unavailable; details withheld."); }
const origin = process.env.TEST_ORIGIN || "http://localhost:3002";
const cards = JSON.parse(await readFile("src/data/generated/hackertube/cards.json", "utf8"));
const pages = [];
for (const path of ["/", "/search?q=space", "/watch/bSfe5M_zG2s", "/watch/WXuK6gekU1Y"]) {
  const response = await fetch(origin + path);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.ok(!process.env.YOUTUBE_API_KEY || !html.includes(process.env.YOUTUBE_API_KEY), "No provider credential in HTML/RSC");
  const ids = cards.filter((card) => html.includes(card.id)).length;
  assert.ok(ids <= 36, "Only requested cards may appear in HTML/RSC");
  assert.ok(!html.includes('"postings":{') && !html.includes("embeddings.npy"));
  pages.push({ path, bytes: Buffer.byteLength(html), distinctCatalogIds: ids });
}
const latency = [], responseBytes = [];
for (let index = 0; index < 21; index++) {
  const start = performance.now();
  const response = await fetch(origin + "/api/catalog/query", { method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify({ view: "feed", seed: "measurement", offset: index * 36, watched: {} }) });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  const text = await response.text();
  const elapsed = performance.now() - start;
  assert.equal(JSON.parse(text).cards.length, 36);
  if (index > 0) { latency.push(elapsed); responseBytes.push(Buffer.byteLength(text)); }
}
latency.sort((a, b) => a - b);
async function bytes(path) {
  const info = await stat(path);
  if (info.isFile()) return info.size;
  return (await Promise.all((await readdir(path)).map((entry) => bytes(join(path, entry))))).reduce((a, b) => a + b, 0);
}
const privacy = [];
for (const path of ["/.env.local", "/package.json", "/src/data/generated/hackertube/cards.json", "/.cache/hackertube/hackertube-data.zip"]) {
  const response = await fetch(origin + path);
  assert.equal(response.status, 404, "Private/source paths must not be HTTP assets");
  privacy.push({ path, status: response.status });
}
const report = { checkedAt: new Date().toISOString(), origin, pages, api: { measuredRequests: latency.length, p50Ms: latency[9], p95Ms: latency[18], minResponseBytes: Math.min(...responseBytes), maxResponseBytes: Math.max(...responseBytes) }, serverBuildBytes: await bytes(".next/server"), privacy, guarantee: "Measurements apply only to this local production build and machine; not a scaling guarantee." };
await mkdir("test-results", { recursive: true });
await writeFile("test-results/runtime.json", JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report, null, 2));
