import test from "node:test";
import assert from "node:assert/strict";
import { playerFailure } from "../src/lib/player-state.ts";

test("removed videos and owner-disabled embeds have different recovery advice", () => {
  assert.equal(playerFailure(100).kind, "unavailable");
  assert.match(playerFailure(100).message, /приватным/);
  assert.match(playerFailure(101).message, /Автор запретил/);
  assert.deepEqual(playerFailure(150), playerFailure(101));
});

test("missing client identity is not misreported as a removed video", () => {
  assert.equal(playerFailure(153).kind, "identity");
  assert.match(playerFailure(153).message, /источнике запроса/);
  for (const code of [2, 5, 0, 999]) {
    assert.equal(playerFailure(code).kind, "playback");
    assert.doesNotMatch(playerFailure(code).message, /Видео удалено/);
  }
});
