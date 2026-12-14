"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CatalogQuery, CatalogResult } from "../lib/catalog-types";
import { usePreferences } from "./preferences";
import { EmptyState, ResultCount, VideoGrid } from "./catalog";

type Props = { view?: CatalogQuery["view"]; category?: CatalogQuery["category"]; query?: string; initialResult?: CatalogResult };
type PageState = { generation: string; result?: CatalogResult; error?: string; loading: boolean };
const retainedPages = new Map<string, { result: CatalogResult; scrollY: number }>();
function retainPage(generation: string, result: CatalogResult) {
  const scrollY = retainedPages.get(generation)?.scrollY ?? 0;
  retainedPages.delete(generation);
  retainedPages.set(generation, { result, scrollY });
  if (retainedPages.size > 8) retainedPages.delete(retainedPages.keys().next().value!);
}
export function CatalogBrowser({ view = "feed", category, query = "", initialResult }: Props) {
  const { ready, seed } = usePreferences();
  // Watched marks are rendered on cards; they never reshuffle or refetch the feed.
  const generation = JSON.stringify([view, category, query, seed]);
  const [page, setPage] = useState<PageState>({ generation: "", result: initialResult, loading: false });
  const request = useRef<AbortController | null>(null);
  const pending = useRef(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const retained = retainedPages.get(generation);
  const current = page.generation === generation ? page : retained ? { generation, result: retained.result, loading: false, error: undefined } : null;
  const result = current?.result ?? (view === "search" && !ready ? initialResult : undefined);
  const hasResult = !!result;

  useLayoutEffect(() => {
    if (!ready || !hasResult) return;
    const savedY = retainedPages.get(generation)?.scrollY ?? 0;
    let restoring = true;
    let leaving = false;
    // Restore after Next's navigation scroll, with the full retained list already rendered.
    const frame = requestAnimationFrame(() => { window.scrollTo({ top: savedY, behavior: "instant" }); restoring = false; });
    const save = () => {
      const entry = retainedPages.get(generation);
      if (entry && !restoring && !leaving) entry.scrollY = window.scrollY;
    };
    const navigate = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="/watch/"]') : null;
      if (!link || link.target === "_blank") return;
      save();
      leaving = true;
    };
    window.addEventListener("scroll", save, { passive: true });
    document.addEventListener("click", navigate, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", save);
      document.removeEventListener("click", navigate, true);
    };
  }, [generation, ready, hasResult]);

  useEffect(() => {
    if (!ready) return;
    if (retainedPages.has(generation)) { pending.current = false; return; }
    const controller = new AbortController();
    request.current?.abort();
    request.current = controller;
    pending.current = true;
    fetch("/api/catalog/query", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ view, category, query, seed: seed || "redsquare-tv", offset: 0, limit: 36 }), signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Не удалось загрузить каталог. Повторите запрос.");
        return await response.json() as CatalogResult;
      })
      .then((data) => { if (!controller.signal.aborted) { retainPage(generation, data); setPage({ generation, result: data, loading: false }); } })
      .catch((error: unknown) => { if (!controller.signal.aborted) setPage({ generation, loading: false, error: error instanceof Error ? error.message : "Не удалось загрузить каталог." }); })
      .finally(() => { if (request.current === controller) pending.current = false; });
    return () => { controller.abort(); request.current?.abort(); };
  }, [ready, view, category, query, generation, seed]);

  const more = useCallback(async () => {
    if (pending.current) return;
    pending.current = true;
    const body: CatalogQuery = { view, category, query, seed: seed || "redsquare-tv", offset: 0, limit: 36 };
    const controller = new AbortController();
    request.current?.abort();
    request.current = controller;
    setPage({ generation, result, loading: true });
    try {
      const response = await fetch("/api/catalog/query", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, offset: result?.nextOffset ?? 0, snapshot: result?.snapshot }), signal: controller.signal, cache: "no-store" });
      if (response.status === 409) {
        const fresh = await fetch("/api/catalog/query", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: controller.signal, cache: "no-store" });
        if (!fresh.ok) throw new Error("Каталог обновился. Повторите загрузку.");
        const data = await fresh.json() as CatalogResult;
        if (!controller.signal.aborted) { retainPage(generation, data); setPage({ generation, result: data, loading: false }); }
        return;
      }
      if (!response.ok) throw new Error("Не удалось загрузить видео. Повторите запрос.");
      const data = await response.json() as CatalogResult;
      if (!controller.signal.aborted) {
        const combined = { ...data, cards: [...(result?.cards ?? []), ...data.cards] };
        retainPage(generation, combined);
        setPage({ generation, result: combined, loading: false });
      }
    } catch (error) {
      if (!controller.signal.aborted) setPage({ generation, result, loading: false, error: error instanceof Error ? error.message : "Не удалось загрузить видео." });
    } finally {
      if (request.current === controller) pending.current = false;
    }
  }, [view, category, query, seed, generation, result, setPage]);

  useEffect(() => {
    const element = sentinel.current;
    if (!element || !ready || !result || result.nextOffset === null || current?.error || current?.loading) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void more();
    }, { rootMargin: "800px 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ready, result, current?.error, current?.loading, more]);

  if (!result && !current?.error) return <div className="local-loading" role="status" aria-busy="true">Загружаем видео…</div>;
  return <section aria-label="Каталог видео" aria-busy={current?.loading}>
    {result && <ResultCount count={result.total} />}
    {result && result.cards.length > 0 ? <VideoGrid items={result.cards} /> : result && <EmptyState title={view === "search" ? "Ничего не нашлось" : "Видео нет"} description={view === "search" ? "Попробуйте другое название, канал или тему на русском или английском." : "В этом разделе пока нет видео."} href="/" action="Все видео" />}
    {current?.error && <div className="catalog-error" role="alert"><p>{current.error}</p><button className="button secondary" type="button" onClick={more}>Повторить загрузку</button></div>}
    {result && result.nextOffset !== null && !current?.error && <div ref={sentinel} className="paging-actions" data-catalog-sentinel="" role="status"><p>{current?.loading ? "Загружаем следующие видео…" : `Показано ${result.cards.length.toLocaleString("ru-RU")} из ${result.total.toLocaleString("ru-RU")}`}</p></div>}
    {result && result.cards.length > 0 && result.nextOffset === null && <p className="catalog-end" role="status">{view === "feed" ? "Все видео раздела показаны" : "Все результаты показаны"}</p>}
  </section>;
}
