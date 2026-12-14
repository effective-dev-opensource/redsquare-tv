import { readFile, mkdir, rename, writeFile } from "node:fs/promises";
import { loadEnvFile } from "node:process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const metadataPath = resolve(root, "src/data/generated/hackertube/provider-metadata.json");
export const MAX_AGE_MS = 29 * 24 * 60 * 60 * 1000;
const idPattern = /^[A-Za-z0-9_-]{11}$/;
const fields = "items(id,snippet(title,channelTitle,publishedAt,defaultAudioLanguage),contentDetails(duration,regionRestriction),statistics(viewCount,likeCount),status(embeddable))";

export function parseDuration(value) {
  if (typeof value !== "string") return undefined;
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(value);
  if (!match || !match.slice(1).some((part) => part !== undefined)) return undefined;
  const total = Number(match[1] || 0) * 86400 + Number(match[2] || 0) * 3600 + Number(match[3] || 0) * 60 + Number(match[4] || 0);
  return Number.isSafeInteger(Math.floor(total)) ? Math.floor(total) : undefined;
}

export function isFresh(entry, now = Date.now()) {
  const timestamp = Date.parse(entry?.checkedAt);
  return Number.isFinite(timestamp) && timestamp <= now && now - timestamp < MAX_AGE_MS;
}

export function batches(ids) {
  const unique = [...new Set(ids)].sort();
  if (unique.some((id) => !idPattern.test(id))) throw new Error("Invalid video ID in metadata input.");
  const result = [];
  for (let index = 0; index < unique.length; index += 50) result.push(unique.slice(index, index + 50));
  return result;
}

function count(value) {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return undefined;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : undefined;
}

export function normalize(item, checkedAt) {
  if (!idPattern.test(item?.id)) throw new Error("Invalid provider response ID.");
  const region = item.contentDetails?.regionRestriction;
  const validRegions = (value) => Array.isArray(value) && value.every((code) => typeof code === "string" && /^[A-Z]{2}$/.test(code));
  return Object.fromEntries(Object.entries({
    checkedAt, status: "available",
    title: typeof item.snippet?.title === "string" ? item.snippet.title : undefined,
    channel: typeof item.snippet?.channelTitle === "string" ? item.snippet.channelTitle : undefined,
    durationSeconds: parseDuration(item.contentDetails?.duration),
    publishedAt: Number.isFinite(Date.parse(item.snippet?.publishedAt)) ? item.snippet.publishedAt : undefined,
    viewCount: count(item.statistics?.viewCount), likeCount: count(item.statistics?.likeCount),
    audioLanguage: typeof item.snippet?.defaultAudioLanguage === "string" ? item.snippet.defaultAudioLanguage : undefined,
    embeddable: typeof item.status?.embeddable === "boolean" ? item.status.embeddable : undefined,
    regionRestriction: region ? {
      ...(validRegions(region.allowed) ? { allowed: region.allowed } : {}),
      ...(validRegions(region.blocked) ? { blocked: region.blocked } : {}),
    } : undefined,
  }).filter(([, value]) => value !== undefined));
}

class MetadataError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

async function requestBatch(ids, { key, endpoint, fetcher, sleep, maxAttempts }) {
  const url = new URL(endpoint);
  url.searchParams.set("part", "contentDetails,snippet,statistics,status");
  url.searchParams.set("id", ids.join(","));
  url.searchParams.set("fields", fields);
  url.searchParams.set("key", key);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    let response;
    try {
      response = await fetcher(url, { signal: AbortSignal.timeout(30_000), redirect: "error" });
    } catch {
      if (attempt + 1 === maxAttempts) throw new MetadataError("Metadata transport failed after bounded retries; request details withheld.");
      await sleep(500 * 2 ** attempt);
      continue;
    }
    if (response.ok) {
      let payload;
      try { payload = await response.json(); } catch { throw new MetadataError("Invalid metadata JSON; response contents withheld."); }
      if (!Array.isArray(payload.items) || payload.items.some((item) => !ids.includes(item.id)) || new Set(payload.items.map((item) => item.id)).size !== payload.items.length) {
        throw new MetadataError("Invalid metadata batch response; response contents withheld.");
      }
      return payload.items;
    }
    if ((response.status === 429 || response.status >= 500) && attempt + 1 < maxAttempts) {
      await sleep(500 * 2 ** attempt);
      continue;
    }
    throw new MetadataError(`Metadata API HTTP ${response.status}; stopped without exposing credentials or response contents.`, response.status);
  }
}

// Metadata belongs to the YouTube video that actually plays (a dub or a film upload), not to RUTUBE targets.
export function playbackTargets(cards) {
  return cards.flatMap((card) => {
    const playback = card.playback ?? { provider: "youtube", videoId: card.id };
    return playback.provider === "youtube" ? [playback.videoId] : [];
  });
}

export async function enrich(ids, cache, options = {}) {
  const now = options.now ?? Date.now();
  const groups = batches(ids);
  const selected = groups.flat();
  const fresh = Object.fromEntries(selected.filter((id) => isFresh(cache[id], now)).map((id) => [id, cache[id]]));
  const pending = selected.filter((id) => !Object.hasOwn(fresh, id));
  const plan = { selected: selected.length, fresh: selected.length - pending.length, pending: pending.length, requests: Math.ceil(pending.length / 50), minimumQuotaUnits: Math.ceil(pending.length / 50) };
  if (options.dryRun) return { cache: fresh, ...plan };
  if (pending.length && !options.key) throw new MetadataError("YOUTUBE_API_KEY is missing; configure the root ignored .env.local privately.");
  const result = { ...fresh };
  // Purge expired values before retrying; a failed refresh never republishes stale provider data.
  await options.persist?.({ ...result });
  const work = batches(pending);
  let cursor = 0;
  let completedRequests = 0;
  let stopped;
  const configuration = { key: options.key, endpoint: options.endpoint ?? "https://www.googleapis.com/youtube/v3/videos", fetcher: options.fetcher ?? fetch, sleep: options.sleep ?? delay, maxAttempts: options.maxAttempts ?? 3 };
  let persistence = Promise.resolve();
  async function worker() {
    while (!stopped && cursor < work.length) {
      const batch = work[cursor++];
      try {
        const items = await requestBatch(batch, configuration);
        const checkedAt = new Date(now).toISOString();
        const returned = new Map(items.map((item) => [item.id, normalize(item, checkedAt)]));
        for (const id of batch) result[id] = returned.get(id) ?? { checkedAt, status: "not-returned" };
        completedRequests++;
        // Serialize atomic writes so concurrent successful batches cannot overwrite each other.
        const snapshot = { ...result };
        persistence = persistence.then(() => options.persist?.(snapshot));
        await persistence;
      } catch (error) { stopped = error; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(options.concurrency ?? 2, work.length) }, worker));
  await persistence;
  if (stopped) throw stopped;
  return { ...plan, completedRequests, cache: result };
}

async function atomicPersist(data) {
  await mkdir(dirname(metadataPath), { recursive: true });
  const temporary = metadataPath + ".tmp";
  await writeFile(temporary, JSON.stringify(data) + "\n", { mode: 0o600 });
  await rename(temporary, metadataPath);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--dry-run")) throw new MetadataError("Only --dry-run is supported; credentials are never arguments.");
  const dryRun = args.includes("--dry-run");
  const cards = JSON.parse(await readFile(resolve(root, "src/data/generated/hackertube/cards.json"), "utf8"));
  let cache = {};
  try { cache = JSON.parse(await readFile(metadataPath, "utf8")); } catch (error) { if (error.code !== "ENOENT") throw new MetadataError("Cannot read metadata cache; contents withheld."); }
  if (!dryRun) {
    try { loadEnvFile(resolve(root, ".env.local")); } catch (error) { if (error.code !== "ENOENT") throw new MetadataError("Cannot load local environment; contents withheld."); }
  }
  const result = await enrich(playbackTargets(cards), cache, { key: process.env.YOUTUBE_API_KEY, dryRun, persist: atomicPersist });
  const { cache: updated, ...summary } = result;
  const counts = {
    available: Object.values(updated).filter((entry) => entry.status === "available").length,
    notReturned: Object.values(updated).filter((entry) => entry.status === "not-returned").length,
    nonEmbeddable: Object.values(updated).filter((entry) => entry.embeddable === false).length,
  };
  console.log(JSON.stringify({ dryRun, ...summary, ...counts, playbackVerified: false }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof MetadataError ? error.message : "Metadata operation failed; details withheld to protect credentials.");
    process.exitCode = 1;
  });
}
