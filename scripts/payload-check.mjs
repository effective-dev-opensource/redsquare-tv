import assert from "node:assert/strict";
import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import { loadEnvFile } from "node:process";
import { join, resolve, dirname } from "node:path";
const root = process.cwd();
try { loadEnvFile(".env.local"); } catch (error) { if (error.code !== "ENOENT") throw new Error("Local environment could not be loaded; details withheld."); }
const cards = JSON.parse(await readFile("src/data/generated/hackertube/cards.json", "utf8"));
async function files(path) {
  const entries = await readdir(path, { withFileTypes: true });
  return (await Promise.all(entries.map((entry) => entry.isDirectory() ? files(join(path, entry.name)) : [join(path, entry.name)]))).flat();
}
const assets = (await files(".next/static")).filter((file) => /\.(js|json|html|txt)$/.test(file));
const foundIds = new Set();
let totalClientBytes = 0;
for (const file of assets) {
  const data = await readFile(file);
  totalClientBytes += data.length;
  assert.ok(!process.env.YOUTUBE_API_KEY || !data.includes(process.env.YOUTUBE_API_KEY), "Credential bytes must not be in client assets");
  const text = data.toString("utf8");
  for (const card of cards) if (text.includes(card.id)) foundIds.add(card.id);
  assert.ok(!text.includes('"postings":{') && !text.includes('"relatedIds":['), "Generated search and detail corpus must stay on server");
}
assert.ok(foundIds.size <= 100, `Client assets contain ${foundIds.size} catalog IDs; inspect dependencies`);
const tracing = [];
for (const route of ["api/catalog/query/route", "watch/[id]/page", "search/page"]) {
  const tracePath = `.next/server/app/${route}.js.nft.json`;
  const trace = JSON.parse(await readFile(tracePath, "utf8"));
  const traced = new Set(trace.files.map((file) => resolve(dirname(tracePath), file)));
  for (const shard of "0123456789abcdef") assert.ok(traced.has(resolve(root, `src/data/generated/hackertube/details/${shard}.json`)), `Missing data shard ${shard} in ${route}`);
  for (const file of ["cards.json", "search-index.json", "runtime-manifest.json"]) assert.ok(traced.has(resolve(root, `src/data/generated/hackertube/${file}`)), `Missing ${file} in ${route}`);
  tracing.push({ route, tracedFiles: trace.files.length, allShards: true });
}
const report = { checkedAt: new Date().toISOString(), clientAssets: assets.length, totalClientBytes, distinctCatalogIdsInClientJavaScript: foundIds.size, fullCatalogInClient: false, providerCredentialInClient: false, tracing };
await mkdir("test-results", { recursive: true });
await writeFile("test-results/payload.json", JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report));
