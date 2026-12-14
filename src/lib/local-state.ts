import type { Watched } from "./catalog-types.ts";

export interface LocalState {
  version: 2;
  watched: Watched;
  theme: "light" | "dark" | "system";
  menuCollapsed: boolean;
}
type StorageBoundary = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export const STORAGE_KEY = "redsquare-tv:preferences:v2";
export const LEGACY_STORAGE_KEY = "redsquare-tv:preferences:v1";
// Card IDs: HackerTube/curated YouTube IDs and film slugs ("film-the-matrix").
const validId = /^(?:[A-Za-z0-9_-]{11}|film-[a-z0-9]+(?:-[a-z0-9]+)*)$/;
export function initialState(): LocalState {
  return { version: 2, watched: {}, theme: "system", menuCollapsed: false };
}
export function parseState(raw: string | null): LocalState | null {
  if (raw === null) return initialState();
  if (raw.length > 512 * 1024) return null;
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return null; }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  if (![1, 2].includes(Number(candidate.version)) || !["light", "dark", "system"].includes(String(candidate.theme)) || (candidate.menuCollapsed !== undefined && typeof candidate.menuCollapsed !== "boolean")) return null;
  const state: LocalState = { ...initialState(), theme: candidate.theme as LocalState["theme"], menuCollapsed: candidate.menuCollapsed === true };
  // Opening history and likes are intentionally not migrated into confirmations.
  if (candidate.version === 1) return state;
  if (candidate.version !== 2 || !candidate.watched || typeof candidate.watched !== "object" || Array.isArray(candidate.watched)) return null;
  const entries = Object.entries(candidate.watched);
  if (entries.length > 10_000) return null;
  for (const [id, at] of entries) {
    if (!validId.test(id) || typeof at !== "number" || !Number.isSafeInteger(at) || at < 1 || at > Date.now() + 300_000) return null;
    state.watched[id] = at;
  }
  return state;
}
export function setWatched(state: LocalState, id: string, watched: boolean, now: number): LocalState {
  if (!validId.test(id) || !Number.isSafeInteger(now) || now < 1 || now > Date.now() + 300_000) return state;
  if (watched === Object.hasOwn(state.watched, id)) return state;
  const next = { ...state.watched };
  if (watched) next[id] = now;
  else delete next[id];
  return { ...state, watched: next };
}
export function loadState(storage: StorageBoundary): { state: LocalState; error: string | null } {
  try {
    const current = storage.getItem(STORAGE_KEY);
    const raw = current ?? storage.getItem(LEGACY_STORAGE_KEY);
    const state = parseState(raw);
    if (!state) return { state: initialState(), error: "Сохранённые настройки повреждены. Используются настройки по умолчанию." };
    if (current === null && raw !== null) {
      const result = saveState(storage, state);
      return { state, error: result.error };
    }
    return { state, error: null };
  } catch {
    return { state: initialState(), error: "Браузер не разрешил прочитать настройки. Изменения доступны в этой вкладке." };
  }
}
export function saveState(storage: StorageBoundary, state: LocalState): { error: string | null } {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return { error: null };
  } catch {
    return { error: "Браузер не разрешил сохранить настройки. Изменения останутся только в этой вкладке." };
  }
}
