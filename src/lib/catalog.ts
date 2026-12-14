import { categories, collections, videos } from "../data/catalog.ts";
import type { AudioLanguage, CategoryId, Collection, Video } from "../data/catalog.ts";

interface VideoFilters {
  category?: CategoryId;
  language?: AudioLanguage;
  query?: string;
  longOnly?: boolean;
  tag?: string;
}

export function filterVideos(items: readonly Video[], filters: VideoFilters): Video[] {
  const query = filters.query?.trim().toLocaleLowerCase("ru") ?? "";
  return items.filter((video) => {
    if (filters.category && video.category !== filters.category) return false;
    if (filters.language && video.audioLanguage !== filters.language) return false;
    if (filters.longOnly && !(video.durationSeconds !== undefined && video.durationSeconds > 3600)) return false;
    if (filters.tag && !video.tags.includes(filters.tag)) return false;
    if (!query) return true;
    return [video.titleRu, video.originalTitle, video.channel, video.summaryRu, ...video.tags]
      .some((field) => field.toLocaleLowerCase("ru").includes(query));
  });
}

export type SearchValues = { [key: string]: string | string[] | undefined };

export function readFilters(values: SearchValues) {
  const lang = typeof values.lang === "string" && ["ru", "en", "unknown"].includes(values.lang) ? values.lang as AudioLanguage : undefined;
  const category = categories.find((item) => item.id === values.category)?.id;
  const query = typeof values.q === "string" ? values.q.slice(0, 200) : "";
  const tag = typeof values.tag === "string" ? values.tag : undefined;
  return { lang, category, query, tag };
}

export function getSubtopics(items: readonly Video[]) {
  const counts = new Map<string, number>();
  for (const video of items) for (const tag of new Set(video.tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "ru"));
}

export function shuffleVideos(items: readonly Video[], random = Math.random): Video[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other]!, result[index]!];
  }
  return result;
}

export function getVideo(id: string): Video | undefined {
  return videos.find((video) => video.id === id);
}

export function getCategory(id: string) {
  return categories.find((category) => category.id === id);
}

export function getCollection(slug: string): Collection | undefined {
  return collections.find((collection) => collection.slug === slug);
}

export function getCollectionVideos(collection: Collection): Video[] {
  return collection.videoIds.flatMap((id) => {
    const video = getVideo(id);
    return video ? [video] : [];
  });
}

export function formatDuration(seconds: number | undefined): string {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return "—";
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const remainder = String(whole % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${remainder}`
    : `${minutes}:${remainder}`;
}

export function validateCatalog(): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  const youtubeIds = new Set<string>();
  const categoryIds = new Set<string>();
  const slugs = new Set<string>();
  const text = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
  const url = (value: unknown): boolean => {
    if (!text(value)) return false;
    try {
      return ["http:", "https:"].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  };
  const date = (value: unknown): boolean => text(value) && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value));

  for (const category of categories) {
    if (categoryIds.has(category.id)) errors.push(`Duplicate category: ${category.id}`);
    categoryIds.add(category.id);
    if (!["engineering", "space", "science", "films"].includes(category.id) || !text(category.nameRu) || !text(category.descriptionRu)) {
      errors.push(`Invalid category fields: ${category.id}`);
    }
  }
  for (const video of videos) {
    if (ids.has(video.id)) errors.push(`Duplicate video ID: ${video.id}`);
    if (youtubeIds.has(video.videoId)) errors.push(`Duplicate YouTube ID: ${video.videoId}`);
    ids.add(video.id);
    youtubeIds.add(video.videoId);
    if (!categoryIds.has(video.category)) errors.push(`Unknown category for ${video.id}: ${video.category}`);
    if (
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(video.id) || video.provider !== "youtube" ||
      !/^[A-Za-z0-9_-]{11}$/.test(video.videoId) ||
      ![video.originalTitle, video.titleRu, video.channel, video.summaryRu, video.whyRu].every(text) ||
      !Array.isArray(video.tags) || video.tags.length === 0 || !video.tags.every(text) ||
      !["ru", "en", "unknown"].includes(video.audioLanguage) ||
      (video.prerequisitesRu !== undefined && !text(video.prerequisitesRu)) ||
      (video.audioNoteRu !== undefined && !text(video.audioNoteRu))
    ) errors.push(`Invalid video fields: ${video.id}`);
    if (video.durationSeconds !== undefined && (!Number.isSafeInteger(video.durationSeconds) || video.durationSeconds <= 0)) {
      errors.push(`Invalid duration: ${video.id}`);
    }
    if (video.sourceUrl !== `https://www.youtube.com/watch?v=${video.videoId}`) errors.push(`Source URL mismatch: ${video.id}`);
    if (
      !["verified", "unknown"].includes(video.subtitles.status) ||
      !Array.isArray(video.subtitles.languages) || !video.subtitles.languages.every(text) ||
      (video.subtitles.status === "unknown" && video.subtitles.languages.length !== 0) ||
      (video.subtitles.status === "verified" && !url(video.subtitles.evidenceUrl))
    ) errors.push(`Invalid subtitle evidence: ${video.id}`);
    if (
      !["hackertube", "manual"].includes(video.provenance.origin) ||
      !date(video.provenance.checkedAt) || !text(video.provenance.notes) ||
      !Array.isArray(video.provenance.evidenceUrls) || video.provenance.evidenceUrls.length === 0 ||
      !video.provenance.evidenceUrls.every(url)
    ) errors.push(`Invalid provenance: ${video.id}`);
    if (
      !["playback-verified", "metadata-only", "unavailable"].includes(video.availability.status) ||
      !date(video.availability.checkedAt) || !text(video.availability.evidence)
    ) errors.push(`Invalid availability evidence: ${video.id}`);
  }
  for (const collection of collections) {
    if (slugs.has(collection.slug)) errors.push(`Duplicate collection: ${collection.slug}`);
    slugs.add(collection.slug);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(collection.slug) || !text(collection.titleRu) || !text(collection.descriptionRu) || !Array.isArray(collection.videoIds) || collection.videoIds.length === 0) {
      errors.push(`Invalid collection fields: ${collection.slug}`);
    }
    const references = new Set<string>();
    for (const id of collection.videoIds) {
      if (!ids.has(id)) errors.push(`Unknown video in ${collection.slug}: ${id}`);
      if (references.has(id)) errors.push(`Duplicate video in ${collection.slug}: ${id}`);
      references.add(id);
    }
  }
  return errors;
}
