# 0003: Use a seeded and language-balanced feed

Date: 2026-11-13, updated 2026-11-15

**Decision.** The feed is a weighted shuffle with a seed, followed by a 16/16 mix of Russian and other videos in each block of 32.

**Why.** Sorting by score would always show the same videos first. A plain shuffle would ignore quality and bury the smaller Russian pool. A seed makes pages consistent without storing anything on the server.

**Alternatives.** Giving all Habr videos the same neutral score was tried first. It was replaced by scores scaled to the rest of the catalog, so stronger Habr videos appear earlier more often.

**Consequences.** Changing the order requires a new snapshot suffix. Otherwise, open pages mix old and new results.
