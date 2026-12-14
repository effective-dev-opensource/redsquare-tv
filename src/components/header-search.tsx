"use client";

import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Icon } from "./icon";

function SearchForm({ query }: { query: string }) {
  const router = useRouter();
  return <form className="header-search" action="/search" role="search" onSubmit={(event) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    const q = String(values.get("q") ?? "").trim();
    if (q) params.set("q", q); else params.delete("q");
    router.push(`/search${params.size ? `?${params}` : ""}`, { scroll: false });
  }}>
    <label className="sr-only" htmlFor="global-search">Поиск по каталогу</label>
    <Icon name="search" />
    <input key={query} id="global-search" name="q" type="search" defaultValue={query} placeholder="Поиск по каталогу" maxLength={200} />
    <button type="submit" aria-label="Найти в каталоге"><Icon name="search" /></button>
  </form>;
}

function CurrentSearch() {
  const params = useSearchParams();
  const pathname = usePathname();
  return <SearchForm query={pathname === "/search" ? (params.get("q") ?? "").slice(0, 200) : ""} />;
}

export function HeaderSearch() {
  return <Suspense fallback={<SearchForm query="" />}><CurrentSearch /></Suspense>;
}
