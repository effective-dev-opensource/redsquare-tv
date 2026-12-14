import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { categories, type Card, type CatalogQuery, type CatalogResult, type Detail, type ProviderMetadata, type QueryCard } from "./catalog-types.ts";
import { legacyIds } from "./legacy-ids.ts";
import { balanceRussianFeed } from "./russian-floor.ts";

const directory = join(process.cwd(), "src/data/generated/hackertube");
const read = <T,>(file: string): T => JSON.parse(readFileSync(join(directory, file), "utf8"));
const cards = read<Card[]>("cards.json");
const byId = new Map(cards.map((card) => [card.id, card]));
const index = read<{ postings: Record<string, [string, number][]> }>("search-index.json");
// Changing feed order must invalidate pagination from the previous deployment.
export const snapshot = `${read<{ snapshot: string }>("runtime-manifest.json").snapshot}-balance-v2`;
let provider: Record<string, ProviderMetadata> = {};
try { provider = read("provider-metadata.json"); }
catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
const detailCache = new Map<string, Record<string, Detail>>();
export function getMetadata(id: string): ProviderMetadata | undefined {
  return provider[id];
}
// Provider metadata is keyed by the YouTube ID that actually plays (a Russian dub for swapped cards).
export function getCard(id: string): QueryCard | undefined {
  const card = byId.get(id);
  if (!card) return;
  const target = card.playback ?? { provider: "youtube", videoId: card.id };
  const metadata = target.provider === "youtube" ? getMetadata(target.videoId) : undefined;
  // The shown title is always the provider's current title for the video that plays.
  return metadata ? { ...card, ...(metadata.title ? { title: metadata.title } : {}), metadata } : card;
}
export function resolveLegacyId(id: string): string | undefined {
  const target = legacyIds[id];
  return target && byId.has(target) ? target : undefined;
}
export async function getDetail(id: string): Promise<Detail | undefined> {
  if (!byId.has(id)) return;
  const shard = createHash("sha256").update(id).digest("hex")[0];
  let details = detailCache.get(shard);
  if (!details) { details = read(`details/${shard}.json`); detailCache.set(shard, details!); }
  return details![id];
}
export async function getRelated(id: string): Promise<QueryCard[]> {
  const detail = await getDetail(id);
  return (detail?.relatedIds ?? []).flatMap((target) => {
    const card = getCard(target);
    return card && card.id !== id && card.metadata?.embeddable !== false && card.metadata?.status !== "not-returned" ? [card] : [];
  }).slice(0, 20);
}
export function tokenize(text: string): string[] {
  return [...new Set(text.normalize("NFKC").toLowerCase().replaceAll("ё", "е").match(/[\p{L}\p{N}+#]+/gu) ?? [])];
}
function search(query: string): Map<string, number> {
  const tokens = tokenize(query);
  let matches = new Map<string, number>();
  for (const [position, token] of tokens.entries()) {
    const postings = new Map(index.postings[token] ?? []);
    matches = position === 0 ? postings : new Map([...matches].flatMap(([id, score]) => postings.has(id) ? [[id, score + postings.get(id)!]] : []));
  }
  return matches;
}
function variedRank(card: Card, seed: string): number {
  const random = (createHash("sha256").update(`${seed}:${card.id}`).digest().readUInt32BE(0) + 1) / 4_294_967_297;
  return -Math.log(random) / (1 + Math.log1p(Math.max(0, card.score)));
}
export function queryCatalog(input: CatalogQuery): CatalogResult {
  const query = input.query?.trim() ?? "";
  const relevance = query ? search(query) : null;
  const ranks = new Map<string, number>();
  const matching = cards.filter((card) => {
    if (input.category && !card.categoryIds.includes(input.category)) return false;
    return !relevance || relevance.has(card.id);
  });
  if (query) matching.sort((a, b) => (relevance!.get(b.id)! - relevance!.get(a.id)!) || b.score - a.score || a.id.localeCompare(b.id, "en"));
  else {
    for (const card of matching) ranks.set(card.id, variedRank(card, input.seed));
    matching.sort((a, b) => ranks.get(a.id)! - ranks.get(b.id)! || a.id.localeCompare(b.id, "en"));
  }
  // Habr uses the approved Cyrillic-title proxy; it does not assert verified Russian audio.
  const ordered = query ? matching : balanceRussianFeed(matching, (card) => card.audioLanguage === "ru" || card.languageSelectionBasis === "title-cyrillic", input.seed);
  const end = input.offset + (input.limit ?? 36);
  return { cards: ordered.slice(input.offset, end).map((card) => getCard(card.id)!), total: matching.length, nextOffset: end < matching.length ? end : null, snapshot };
}
export function validateQuery(value: unknown): CatalogQuery {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Некорректный запрос каталога.");
  const input = value as Record<string, unknown>;
  if (!["feed", "search"].includes(String(input.view)) ||
      typeof input.seed !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(input.seed) ||
      !Number.isSafeInteger(input.offset) || (input.offset as number) < 0 || (input.offset as number) > cards.length ||
      (input.limit !== undefined && (!Number.isSafeInteger(input.limit) || (input.limit as number) < 1 || (input.limit as number) > 36)) ||
      (input.category !== undefined && !categories.some((category) => category.id === input.category)) ||
      (input.query !== undefined && (typeof input.query !== "string" || input.query.length > 200)) ||
      (input.snapshot !== undefined && (typeof input.snapshot !== "string" || input.snapshot.length > 128))) throw new Error("Некорректные параметры каталога.");
  return { view: input.view as CatalogQuery["view"], seed: input.seed, offset: input.offset as number, category: input.category as CatalogQuery["category"], query: input.query as string | undefined, limit: input.limit as number | undefined, snapshot: input.snapshot as string | undefined };
}
