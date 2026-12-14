"use client";

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { STORAGE_KEY, LEGACY_STORAGE_KEY, initialState, loadState, saveState, setWatched as updateWatched, type LocalState } from "../lib/local-state";

type Snapshot = { state: LocalState; ready: boolean; storageError: string | null; seed: string };
type Preferences = Snapshot & {
  setWatched(id: string, watched: boolean): void;
  setTheme(theme: LocalState["theme"]): void;
  toggleMenu(): void;
};
const serverSnapshot: Snapshot = { state: initialState(), ready: false, storageError: null, seed: "" };
let snapshot = serverSnapshot;
const listeners = new Set<() => void>();
const PreferencesContext = createContext<Preferences | null>(null);

function restore() {
  try {
    const result = loadState(window.localStorage);
    snapshot = { state: result.state, ready: true, storageError: result.error, seed: snapshot.seed || crypto.randomUUID() };
  } catch {
    snapshot = { ...snapshot, seed: snapshot.seed || crypto.randomUUID(), ready: true, storageError: "Локальное хранилище недоступно. Данные останутся только в этой вкладке." };
  }
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!snapshot.ready) restore();
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === LEGACY_STORAGE_KEY || event.key === null) restore();
  };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}
function update(transform: (previous: LocalState) => LocalState) {
  if (!snapshot.ready) return;
  let state: LocalState;
  let error: string | null;
  try {
    // Re-read before each mutation so a background tab does not overwrite newer unrelated changes.
    const loaded = loadState(window.localStorage);
    const latest = snapshot.storageError || loaded.error ? snapshot.state : loaded.state;
    state = transform(latest);
    error = saveState(window.localStorage, state).error;
  } catch {
    state = transform(snapshot.state);
    error = "Браузер не разрешает сохранять данные. Изменения доступны только до перезагрузки.";
  }
  snapshot = { state, ready: true, storageError: error, seed: snapshot.seed };
  listeners.forEach((listener) => listener());
}
const actions = {
  setWatched: (id: string, watched: boolean) => update((previous) => updateWatched(previous, id, watched, Date.now())),
  setTheme: (theme: LocalState["theme"]) => update((previous) => ({ ...previous, theme })),
  toggleMenu: () => update((previous) => ({ ...previous, menuCollapsed: !previous.menuCollapsed })),
};
const getSnapshot = () => snapshot;
const getServerSnapshot = () => serverSnapshot;

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const store = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  useEffect(() => {
    if (!store.ready) return;
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const theme = store.state.theme === "system" ? (query.matches ? "dark" : "light") : store.state.theme;
      document.documentElement.dataset.theme = theme;
      document.documentElement.style.colorScheme = theme;
    };
    apply();
    if (store.state.theme !== "system") return;
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, [store.ready, store.state.theme]);
  const value = useMemo(() => ({ ...store, ...actions }), [store]);
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const value = useContext(PreferencesContext);
  if (!value) throw new Error("usePreferences requires PreferencesProvider");
  return value;
}
