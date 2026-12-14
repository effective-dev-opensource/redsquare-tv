# RedSquare TV

A curated video library with a Russian interface: engineering, space, science and films about IT. Next.js and TypeScript, a static generated catalog, no database and no accounts.

## Read when needed

- `docs/ARCHITECTURE.md`: data flow, feed, search, player. Read it before changing `src/lib` or `scripts`.
- `docs/CATALOG.md`: sources and selection rules. Read it before changing `data`.
- `docs/decisions/`: why the main technical choices were made. Read it before reversing one.

## Commands

Node.js 26, npm and Python 3.

- `npm ci`, then `npm run dev`: local site on http://localhost:3000
- `npm run verify`: lint, types, tests and production build
- `node --test tests/query.test.ts`: one test file
- `npm run catalog:check`: validate the generated catalog offline
- `npm run build && npm start -- -p 3001`, then `npm run test:browser`: browser checks; needs Google Chrome and network access

## Rules

- Do not edit `src/data/generated` by hand: the next import overwrites it. Change `data/` or `scripts/`, then run the import. The exception is `provider-metadata.json`, which `npm run catalog:metadata` writes.
- Never change a card `id`: page URLs and watched marks depend on it. To play another upload, change `playback`.
- Load the catalog only on the server, through `src/lib/catalog-server.ts`. The full catalog must not reach the browser bundle.
- Show the provider's own video title. Do not write replacements.
- Interface text is Russian. Code, comments, documentation and commits are English.
- Node runs the tests without a compile step: use erasable TypeScript syntax. In files that tests load, runtime imports of local modules need the `.ts` extension.
- New external hosts for players, images or requests must be added to the Content Security Policy in `next.config.ts`.
- Keep secrets in `.env.local`. Never commit or print them.
- Do not download or rehost videos.

## Done when

- `npm run verify` passes.
- For interface or player changes, the page was checked in a browser at desktop and 360 px widths, and a real video starts.
- Documentation matches the new behavior.
