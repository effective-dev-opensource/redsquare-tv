import assert from "node:assert/strict";
import test from "node:test";
import { STORAGE_KEY, LEGACY_STORAGE_KEY, initialState, loadState, parseState, saveState, setWatched } from "../src/lib/local-state.ts";

const first = "WXuK6gekU1Y";
const second = "bSfe5M_zG2s";
function memoryStorage() {
  const values = new Map<string, string>();
  return { values, getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
}

test("confirmations are idempotent, reversible and retain the first confirmation time", () => {
  const initial = initialState();
  const once = setWatched(initial, first, true, 100);
  assert.deepEqual(initial.watched, {});
  assert.deepEqual(once.watched, { [first]: 100 });
  assert.equal(setWatched(once, first, true, 500), once);
  const two = setWatched(once, second, true, 200);
  assert.deepEqual(two.watched, { [first]: 100, [second]: 200 });
  const unmarked = setWatched(two, first, false, 300);
  assert.deepEqual(unmarked.watched, { [second]: 200 });
  assert.equal(setWatched(unmarked, first, false, 400), unmarked);
  assert.deepEqual(setWatched(unmarked, first, true, 500).watched, { [second]: 200, [first]: 500 });
});

test("only structurally valid video IDs and timestamps can become confirmations", () => {
  const state = initialState();
  for (const id of ["missing", "__proto__", "https://example.org/video", "abcdefghijkl"]) assert.equal(setWatched(state, id, true, 100), state);
  for (const timestamp of [0, -1, NaN, Infinity, 1.5, 8.64e15 + 1]) assert.equal(setWatched(state, first, true, timestamp), state);

});

test("migration retains theme and menu but never upgrades old openings or likes", () => {
  const storage = memoryStorage();
  const old = { version: 1, likedIds: [first], history: [{ videoId: second, openedAt: 200 }], theme: "dark", menuCollapsed: true };
  storage.values.set(LEGACY_STORAGE_KEY, JSON.stringify(old));
  const expected = { ...initialState(), theme: "dark" as const, menuCollapsed: true };
  assert.deepEqual(loadState(storage), { state: expected, error: null });
  assert.equal(storage.values.get(STORAGE_KEY), JSON.stringify(expected));
  assert.deepEqual(loadState(storage).state.watched, {});
  const confirmed = setWatched(expected, first, true, 500);
  saveState(storage, confirmed);
  assert.deepEqual(loadState(storage).state, confirmed);
});

test("confirmation persistence is independent of catalog presence and pagination", () => {
  const storage = memoryStorage();
  const state = { ...setWatched(initialState(), first, true, 500), theme: "light" as const, menuCollapsed: true };
  saveState(storage, state);
  assert.deepEqual(loadState(storage), { state, error: null });
  assert.deepEqual(parseState(JSON.stringify(state)), state);
  assert.deepEqual(loadState(memoryStorage()), { state: initialState(), error: null });
});

test("malformed state is rejected at the storage boundary without throwing", () => {
  const malformed: unknown[] = [true, 1, [], {}, { ...initialState(), version: 3 }, { ...initialState(), version: "2" }, { ...initialState(), watched: null }, { ...initialState(), watched: [] }, { ...initialState(), watched: { [first]: -1 } }, { ...initialState(), watched: { [first]: "1" } }, { ...initialState(), watched: { invalid: 1 } }, { ...initialState(), theme: "sepia" }, { ...initialState(), menuCollapsed: "false" }];
  for (const value of malformed) assert.equal(parseState(JSON.stringify(value)), null);
  for (const value of ["{", "undefined", "", "null", "x".repeat(512 * 1024 + 1)]) assert.equal(parseState(value), null);
  assert.deepEqual(parseState(null), initialState());
});

test("blocked and corrupt storage remain usable and report persistence limits", () => {
  const storage = memoryStorage();
  storage.values.set(STORAGE_KEY, "{broken");
  assert.deepEqual(loadState(storage).state, initialState());
  assert.equal(typeof loadState(storage).error, "string");
  storage.getItem = () => { throw new Error("SecurityError"); };
  assert.equal(typeof loadState(storage).error, "string");
  const state = setWatched(loadState(storage).state, first, true, 100);
  storage.setItem = () => { throw new Error("QuotaExceededError"); };
  assert.equal(typeof saveState(storage, state).error, "string");
  assert.deepEqual(state.watched, { [first]: 100 });
});

test("migration write failure does not discard appearance or create fake watches", () => {
  const storage = memoryStorage();
  storage.values.set(LEGACY_STORAGE_KEY, JSON.stringify({ version: 1, theme: "light", menuCollapsed: true, history: [{ videoId: first, openedAt: 100 }] }));
  storage.setItem = () => { throw new Error("QuotaExceededError"); };
  assert.deepEqual(loadState(storage).state, { ...initialState(), theme: "light", menuCollapsed: true });
  assert.equal(typeof loadState(storage).error, "string");
});

test("Film slugs can be marked watched and survive a reload; malformed slugs cannot", () => {
  const marked = setWatched(initialState(), "film-the-matrix", true, 1_700_000_000_000);
  assert.equal(marked.watched["film-the-matrix"], 1_700_000_000_000);
  assert.deepEqual(parseState(JSON.stringify({ version: 2, theme: "system", watched: marked.watched }))?.watched, marked.watched);
  for (const bad of ["film-", "film-The-Matrix", "film--x", "movie-the-matrix"]) assert.deepEqual(setWatched(initialState(), bad, true, 1_700_000_000_000).watched, {});
});
