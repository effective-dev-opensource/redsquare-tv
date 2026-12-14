# 0002: Separate card identity from playback

Date: 2026-11-11

**Decision.** Every card keeps a permanent `id`. An optional `playback` field points to the YouTube or RUTUBE video that plays.

**Why.** Some English videos have a good Russian dub, some films are available only on RUTUBE, and uploads disappear. Replacing the upload must not break links, related videos or watched marks.

**Consequences.** Provider metadata is keyed by the playing video, not by the card. RUTUBE may show its own ads before a video.
