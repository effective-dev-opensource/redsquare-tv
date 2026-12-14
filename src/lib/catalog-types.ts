import type { Playback } from "./playback";
export type CategoryId = "engineering" | "space" | "science" | "films";
export const categories: { id: CategoryId; title: string; description: string }[] = [
  { id: "engineering", title: "Программная инженерия", description: "Программирование, системы и история вычислений" },
  { id: "space", title: "Космос", description: "Исследование космоса и астрофизика" },
  { id: "science", title: "Научпоп", description: "Математика, физика и живая наука" },
  { id: "films", title: "Фильмы про IT", description: "Документальные и художественные фильмы про IT" },
];
export type Card = {
  id: string; title: string; channel: string; summary: string; tags: string[];
  topicIds: string[]; categoryIds: CategoryId[]; score: number; recommenders: number; citations: number;
  // Optional fields; absent `playback` means YouTube with the stable `id`.
  playback?: Playback;
  originalTitle?: string;
  audioLanguage?: "ru" | "en";
  durationSeconds?: number;
  viewCount?: number;
  source?: "film" | "ru-curated" | "habr";
  languageSelectionBasis?: "title-cyrillic";
  year?: number | null;
  translation?: { channel: string; channelUrl: string; kind: "dub" };
  originalChannel?: string;
};
export type FilmDetail = {
  year: number | null; kind: "documentary" | "feature"; uploader?: string; uploaderUrl?: string;
  uploaderType: "official" | "unofficial-reupload"; providerTitle?: string; audioEvidence?: string; checkedAt: string;
};
export type YouTubeComment = { author: string; text: string; likeCount: number };
export type CuratedDetail = { channelUrl?: string; viewCount?: number; likeCount?: number; commentCount?: number; comments: YouTubeComment[] };
export type HabrArticle = { id: string; url: string; title: string; score: number; date?: string; kind?: string };
export type HabrDetail = { articles: HabrArticle[]; languageSelectionBasis?: "title-cyrillic"; missingDescriptionEvidence?: boolean; categoryUncertain?: boolean };
export type Mention = { author: string; date: string; url: string; text: string; recommendation: boolean };
export type Detail = { id: string; description: string; why: string; mentions: Mention[]; relatedIds: string[]; film?: FilmDetail; curated?: CuratedDetail; habr?: HabrDetail };
export type ProviderMetadata = {
  checkedAt: string; status: "available" | "not-returned";
  title?: string; channel?: string; durationSeconds?: number; publishedAt?: string;
  viewCount?: number; likeCount?: number; audioLanguage?: string; embeddable?: boolean;
  regionRestriction?: { allowed?: string[]; blocked?: string[] };
};
export type Watched = Record<string, number>;
export type CatalogQuery = {
  view: "feed" | "search"; category?: CategoryId; query?: string;
  seed: string; offset: number; limit?: number; snapshot?: string;
};
export type QueryCard = Card & { metadata?: ProviderMetadata };
export type CatalogResult = { cards: QueryCard[]; total: number; nextOffset: number | null; snapshot: string };
// One line under a card title: films and curated videos have no HN signal to show.
export function cardSourceLine(card: Card): string {
  if (card.source === "habr") return "Упоминается на Хабре";
  if (card.source === "film") return card.year ? `Фильм, ${card.year}` : "Фильм";
  if (card.source === "ru-curated") return "Подборка RedSquare TV";
  return card.recommenders > 0 ? `Рекомендовали в HN: ${card.recommenders}` : `Упоминания в HN: ${card.citations}`;
}
