import type { Metadata } from "next";
import { PageHeading } from "../../components/catalog";
import { CatalogBrowser } from "../../components/home-grid";
import { queryCatalog } from "../../lib/catalog-server";

export const metadata: Metadata = { title: "Поиск" };
export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const raw = (await searchParams).q;
  const query = (typeof raw === "string" ? raw : "").slice(0, 200).trim();
  const result = queryCatalog({ view: "search", query, seed: "redsquare-tv", offset: 0, limit: 36 });
  return <><PageHeading title={query ? `Поиск: ${query}` : "Поиск по каталогу"} description="Названия, каналы, описания и темы на русском и английском." /><CatalogBrowser key={query} view="search" query={query} initialResult={result} /></>;
}
