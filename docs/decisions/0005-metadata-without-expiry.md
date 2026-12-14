# 0005: Keep provider metadata without an expiry date

Date: 2026-12-14

**Decision.** `provider-metadata.json` is committed, and the site uses it regardless of its age. Previously the site ignored entries older than 29 days.

**Why.** Titles and durations rarely change. With the limit, a site that was not refreshed for a month lost durations and view counts, and a fresh clone did not have them at all.

**Consequences.** View counts and availability can be out of date. Run `npm run catalog:metadata` to refresh them.
