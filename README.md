# RedSquare TV

A curated video library with a Russian interface: engineering, space, science and films about IT.

The catalog holds 4,612 videos selected from HackerTube, Habr and hand-picked Russian channels. Videos play in the official YouTube and RUTUBE players; this project does not host or download them. There are no accounts and no analytics. Watched marks and the theme stay in the browser.

## Features

- A shuffled feed that mixes sources and keeps Russian-language videos on every page
- Four categories, and search in Russian and English
- Watch pages with a description, related videos, and Hacker News, Habr or YouTube discussion context
- Light and dark themes, desktop and mobile layouts

## Quick start

You need Node.js 26 and npm. Python 3 is also needed for the tests and the catalog scripts. Running the site requires no API keys.

```sh
npm ci
npm run dev
```

Open http://localhost:3000.

For a production build:

```sh
npm run build
npm start
```

## Commands

| Command | Purpose |
| --- | --- |
| `npm run verify` | Lint, type check, tests and production build |
| `npm test` | Tests only |
| `npm run catalog:check` | Validate the generated catalog offline |
| `npm run catalog:import` | Rebuild the catalog from a HackerTube export and the files in `data/` |
| `npm run catalog:metadata` | Refresh YouTube titles, durations and view counts; needs `YOUTUBE_API_KEY` |
| `npm run test:browser` | Browser checks against a running site; needs Google Chrome |

`npm run test:browser` expects the site on port 3001. Set `TEST_ORIGIN` to use another address. It plays real videos, so it needs access to YouTube and RUTUBE. Reports go to `test-results/`.

## Project layout

| Path | Contents |
| --- | --- |
| `src/app`, `src/components` | Next.js pages and interface |
| `src/lib` | Catalog queries, feed balancing, player and browser state |
| `src/data/generated` | Generated catalog that the site reads |
| `data` | Editable catalog inputs: films, dubs, curated and Habr videos |
| `scripts` | Catalog import, browser checks and deployment |
| `docs` | Architecture, catalog rules and technical decisions |

Start with [Architecture](docs/ARCHITECTURE.md). Instructions for AI coding agents are in [CLAUDE.md](CLAUDE.md); `AGENTS.md` is a link to the same file.

## Updating the catalog

Selection rules are in [docs/CATALOG.md](docs/CATALOG.md).

1. Edit the files in `data/`.
2. Download the HackerTube export from https://hackertube.org and run the import:

   ```sh
   npm run catalog:import -- --source path/to/hackertube-data.zip
   ```

3. Run `npm run verify`.

The importer is pinned to one export by checksum, so a newer export needs a reviewed change in `scripts/catalog-import.py`.

To refresh YouTube metadata, put `YOUTUBE_API_KEY` in `.env.local` and run `npm run catalog:metadata`. The committed metadata was collected in November 2026 and does not expire in the app, so view counts and availability can be out of date.

## Deployment

The site is a standard Next.js application and runs on any host that supports Node.js 26.

`scripts/deploy.mjs` is an optional helper for a personal Vercel Hobby project. It uploads only an allowlisted set of files. Put `VERCEL_TOKEN` in `.env.local`, run `npm run deploy:manifest` to see the files and their fingerprint, then deploy that exact set:

```sh
VERCEL_APPROVED_MANIFEST_SHA256=<fingerprint> npm run deploy:production
```

Never commit `.env.local`.

## License and data

The source code is available under the [MIT License](LICENSE). The license does not cover third-party content:

- Catalog data from [HackerTube](https://hackertube.org), based on [open-index/hacker-news](https://huggingface.co/datasets/open-index/hacker-news), is licensed under [ODC-By 1.0](https://opendatacommons.org/licenses/by/1-0/).
- Videos, titles, thumbnails, comments and Habr articles belong to their authors and platforms.
- Golos Text and Unbounded are licensed under the SIL Open Font License; the license texts are in `public/fonts`.
