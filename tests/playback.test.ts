import test from "node:test";
import assert from "node:assert/strict";
import { isTrustedRutubeThumbnail, isValidPlayback, parseRutubeMessage, resolvePlayback } from "../src/lib/playback.ts";

const rutubeId = "f017bbcc6b58b6c2ef20b19e34d25836";

test("absent playback falls back to YouTube with the stable card ID", () => {
  const resolved = resolvePlayback({ id: "bSfe5M_zG2s" });
  assert.equal(resolved.provider, "youtube");
  assert.equal(resolved.videoId, "bSfe5M_zG2s");
  assert.equal(resolved.sourceUrl, "https://www.youtube.com/watch?v=bSfe5M_zG2s");
  assert.equal(resolved.providerName, "YouTube");
});

test("a swapped YouTube target plays the dub but keeps the card ID out of the URL", () => {
  const resolved = resolvePlayback({ id: "aoag03mSuXQ", playback: { provider: "youtube", videoId: "G1RGpFxPD-w" } });
  assert.equal(resolved.sourceUrl, "https://www.youtube.com/watch?v=G1RGpFxPD-w");
  assert.equal(resolved.posterUrl, "https://i.ytimg.com/vi/G1RGpFxPD-w/hqdefault.jpg");
});

test("RUTUBE playback resolves to the video page and trusted cover", () => {
  const resolved = resolvePlayback({ id: "film-pirates", playback: { provider: "rutube", videoId: rutubeId, thumbnailUrl: "https://pic.rtbcdn.ru/video/x.jpg" } });
  assert.equal(resolved.providerName, "RUTUBE");
  assert.equal(resolved.sourceUrl, `https://rutube.ru/video/${rutubeId}/`);
  assert.equal(resolved.posterUrl, "https://pic.rtbcdn.ru/video/x.jpg");
});

test("provider validation accepts only 11-char YouTube and 32-hex RUTUBE IDs with trusted covers", () => {
  assert.ok(isValidPlayback({ provider: "youtube", videoId: "G1RGpFxPD-w" }));
  assert.ok(!isValidPlayback({ provider: "youtube", videoId: "short" }));
  assert.ok(!isValidPlayback({ provider: "youtube", videoId: "G1RGpFxPD-w", thumbnailUrl: "https://pic.rtbcdn.ru/a.jpg" }));
  assert.ok(isValidPlayback({ provider: "rutube", videoId: rutubeId, thumbnailUrl: "https://pic.rutube.ru/a.jpg" }));
  assert.ok(!isValidPlayback({ provider: "rutube", videoId: rutubeId.toUpperCase(), thumbnailUrl: "https://pic.rutube.ru/a.jpg" }));
  assert.ok(!isValidPlayback({ provider: "rutube", videoId: rutubeId, thumbnailUrl: "https://evil.example/a.jpg" }));
  assert.ok(!isValidPlayback({ provider: "vk", videoId: rutubeId }));
  assert.ok(!isTrustedRutubeThumbnail("http://pic.rtbcdn.ru/a.jpg"));
  assert.ok(!isTrustedRutubeThumbnail("https://user:pass@pic.rtbcdn.ru/a.jpg"));
  assert.ok(!isTrustedRutubeThumbnail("https://pic.rtbcdn.ru.evil.example/a.jpg"));
});

test("RUTUBE messages map to player events and ignore malformed payloads", () => {
  assert.deepEqual(parseRutubeMessage(JSON.stringify({ type: "player:ready", data: {} })), { kind: "ready" });
  assert.deepEqual(parseRutubeMessage({ type: "player:changeState", data: { state: "completed" } }), { kind: "state", state: "ended" });
  assert.deepEqual(parseRutubeMessage({ type: "player:changeState", data: { state: "stopped" } }), { kind: "state", state: "ended" });
  assert.deepEqual(parseRutubeMessage({ type: "player:changeState", data: { state: "playing" } }), { kind: "state", state: "playing" });
  assert.deepEqual(parseRutubeMessage({ type: "player:currentTime", data: { time: 12.5 } }), { kind: "time", time: 12.5 });
  assert.deepEqual(parseRutubeMessage({ type: "player:playComplete", data: {} }), { kind: "complete" });
  assert.equal(parseRutubeMessage({ type: "player:rollState", data: { state: "play" } }).kind, "advertising");
  assert.equal(parseRutubeMessage({ type: "player:rollState", data: { state: "stop" } }).kind, "content");
  assert.equal(parseRutubeMessage("{not json").kind, "ignore");
  assert.equal(parseRutubeMessage({ type: "player:currentTime", data: { time: -1 } }).kind, "ignore");
  assert.equal(parseRutubeMessage(null).kind, "ignore");
});
