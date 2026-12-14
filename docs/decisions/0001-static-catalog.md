# 0001: Generate a static catalog

Date: 2026-11-10

**Decision.** Scripts build the catalog ahead of time, and the site reads JSON files on the server. Search uses a prebuilt lexical index with Russian and English aliases.

**Why.** The catalog changes rarely. Static files need no database, make every catalog change reviewable in Git and keep hosting simple.

**Consequences.** Any catalog change needs a new build. Generated files are large and live in Git. Search finds words, not meaning; semantic search was postponed.
