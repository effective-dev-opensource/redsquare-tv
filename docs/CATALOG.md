# Catalog

## Categories

| ID | Name on the site | Contents |
| --- | --- | --- |
| `engineering` | Программная инженерия | Programming, systems, computing history |
| `space` | Космос | Space exploration and astrophysics |
| `science` | Научпоп | Mathematics, physics, life sciences |
| `films` | Фильмы про IT | Documentary and feature films about IT |

A video can belong to several categories. Every space video also belongs to science.

## Sources

| Source | Input | Videos |
| --- | --- | --- |
| [HackerTube](https://hackertube.org) export of 2026-10-31 | `data/hackertube/` | 3,340 selected of 6,454 |
| Films about IT | `data/films.json` | 27 |
| Russian dubs of HackerTube videos | `data/ru-swaps.json` | 138 replaced in place |
| Curated Russian videos | `data/ru-curated.json` | 376 |
| Videos from Habr articles | `data/habr-videos.json` | 873 new |

The catalog has 4,612 videos in total. Current counts are in `data/hackertube/manifest.json`.

## Selection rules

- **Level.** Choose material that gives an interested viewer something new. Skip school-level lessons, "from scratch" courses, news digests and sensational or pseudo-scientific videos.
- **Films.** Only complete films about IT, not trailers, episodes or reviews. `uploaderType` in `data/films.json` records whether the upload is official.
- **Dubs.** A Russian dub replaces only the playback target and the shown title. The card ID, categories, score and discussions stay. Reviewed pairs are in `data/ru-swap-decisions.json`.
- **Curated videos.** Channels and limits are in `data/ru-curated-channels.json`, and review results are in `data/ru-curated-reviews.json`.
- **Habr.** Videos shorter than 240 seconds are excluded. Article ratings are shown as context and do not set the feed score.

## Scores

`score` affects only the feed and search order.

- HackerTube videos keep the score from the export, which is based on Hacker News recommendations.
- Films use the median catalog score.
- Curated videos are mapped to the HackerTube scale by percentile within their subject.
- Habr scores are scaled so that their median matches the rest of the catalog.

## Changing the catalog

1. Edit the input in `data/`.
2. Run `npm run catalog:import -- --source <HackerTube ZIP or extracted directory>`.
3. Run `npm run verify`.

The importer stops if the export checksum or the approved HackerTube counts change. Adopting a newer export means reviewing the mapping and updating both.

`npm run catalog:metadata` refreshes YouTube data and needs `YOUTUBE_API_KEY`. It discards entries older than 29 days before requesting new ones. If a refresh fails halfway, restore the file with `git restore src/data/generated/hackertube/provider-metadata.json`.

## Limits of the data

Metadata and recommendations do not prove that a video is accurate or plays in every region. Videos can be removed or blocked by their platforms at any time. Third-party rights are described in the [README](../README.md#license-and-data).
