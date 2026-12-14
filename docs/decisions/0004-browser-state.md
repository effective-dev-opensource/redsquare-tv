# 0004: Keep viewer state in the browser

Date: 2026-11-10

**Decision.** There are no accounts. Watched marks and settings are stored in `localStorage`. Watched videos stay in the feed with a mark. There is no viewing history and no progress tracking.

**Why.** Visitors need to see what they have already watched, and that does not require personal data on a server. Hiding watched videos or reshuffling after each mark made the feed harder to follow.

**Consequences.** Marks do not move between devices and disappear when browser data is cleared.
