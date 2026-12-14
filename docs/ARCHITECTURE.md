# Architecture

RedSquare TV is a Next.js App Router application. It reads a catalog generated ahead of time from JSON files. There is no database, and serving a page makes no request to a provider API.

## Data flow

```text
HackerTube export ─┐
data/*.json ───────┼─> scripts/catalog-import.py ─> src/data/generated/hackertube/
                   │
YouTube Data API ──┴─> scripts/catalog-metadata.mjs ─> provider-metadata.json
                                                          │
browser <── pages and /api/catalog/query <── src/lib/catalog-query.ts
```

The importer selects videos from the HackerTube export by the topics in `data/hackertube/category-map.json`. It then applies four overlays in this order: films, Russian dubs, curated Russian videos, Habr videos. Finally, it builds the search index. The export is pinned by SHA-256.

## Generated files

| File | Contents |
| --- | --- |
| `cards.json` | One short record per video |
| `details/<0-f>.json` | Descriptions, discussions and related IDs; the shard is the first hex digit of SHA-256 of the card ID |
| `search-index.json` | Weighted token index |
| `provider-metadata.json` | YouTube titles, durations and statistics, keyed by the video that plays |
| `runtime-manifest.json` | Snapshot ID, counts and attribution |

`npm run catalog:check` validates these files together.

## Cards and playback

A card has a stable `id`: a YouTube video ID or a `film-<slug>`. Without a `playback` field, the player uses the `id` on YouTube. With it, the player uses the given YouTube or RUTUBE video instead. URLs, related videos and watched marks keep using the card `id`. Types are in `src/lib/catalog-types.ts`, and provider validation is in `src/lib/playback.ts`.

## Feed

`queryCatalog` in `src/lib/catalog-query.ts` orders the feed in two steps:

1. A weighted shuffle. Each card gets the rank `-ln(U) / (1 + ln(1 + score))`, where `U` comes from a hash of the seed and the card ID. Higher scores appear earlier more often, and the same seed always gives the same order.
2. `balanceRussianFeed` mixes the result so that each block of 32 cards has 16 Russian cards and 16 others while both pools last.

The browser keeps one seed until a full page reload and loads pages of 36 cards. A request with an old snapshot ID gets HTTP 409 after the catalog changes. Change the snapshot suffix in `catalog-query.ts` whenever you change the feed order.

The "Russian" pool contains videos with Russian audio and Habr videos with a Cyrillic title. A Cyrillic title does not prove Russian audio.

## Search

Search is lexical. A query is split into tokens, and a card must match every token. Titles weigh more than topics, tags, channels and descriptions. Russian aliases for topics and categories make Russian queries work on English videos.

## Player

`src/components/player.tsx` embeds `youtube-nocookie.com` or RUTUBE and listens to player messages. The iframe is created after the visitor starts the video. When the video ends, the card is marked as watched and the player is replaced by a screen with replay and undo buttons.

## Browser state

`src/lib/local-state.ts` stores watched marks, the theme and the menu state in `localStorage`. The data never goes to the server. Invalid stored data is replaced by defaults.

## Security boundaries

- `/api/catalog/query` rejects cross-origin requests, large bodies and invalid parameters.
- `next.config.ts` sets the Content Security Policy and allows only the required video and image hosts.
- `scripts/deploy.mjs` uploads only an allowlisted set of files and stops if it finds credentials.

## Legacy code

`src/data/catalog.ts` and `src/lib/catalog.ts` hold the first 16-video catalog. The site no longer uses them; only `tests/catalog.test.ts` does. Old page addresses such as `/liked` and `/history` redirect to current pages.
