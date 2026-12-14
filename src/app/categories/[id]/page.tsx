import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { categories } from "../../../lib/catalog-types";
import { PageHeading } from "../../../components/catalog";
import { CatalogBrowser } from "../../../components/home-grid";

type Props = { params: Promise<{ id: string }> };
export function generateStaticParams() { return categories.map(({ id }) => ({ id })); }
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = (await params).id;
  return { title: categories.find((item) => item.id === id)?.title ?? "Тема не найдена" };
}
export default async function Category({ params }: Props) {
  const id = (await params).id;
  const category = categories.find((item) => item.id === id);
  if (!category) notFound();
  return <><PageHeading title={category.title} /><CatalogBrowser key={category.id} category={category.id} /></>;
}
