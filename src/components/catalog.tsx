"use client";

import Link from "next/link";
import { memo, type ReactNode } from "react";
import { cardSourceLine, type QueryCard } from "../lib/catalog-types";
import { Icon } from "./icon";
import { formatDuration } from "../lib/format";
import { Thumbnail, WatchedBadge } from "./video-interactions";
import { usePreferences } from "./preferences";

export function PageHeading({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return <header className="page-heading"><h1>{title}</h1>{description && <p className="page-description">{description}</p>}{children}</header>;
}
export function EmptyState({ title, description, href = "/", action = "Вернуться к видео" }: { title: string; description: string; href?: string; action?: string }) {
  return <div className="empty-state"><span className="empty-mark" aria-hidden="true">[ ]</span><h2>{title}</h2><p>{description}</p><Link href={href} className="button secondary">{action}<Icon name="arrow" /></Link></div>;
}
export const VideoCard = memo(function VideoCard({ video, eager = false, compact = false }: { video: QueryCard; eager?: boolean; compact?: boolean }) {
  const metadata = video.metadata;
  const views = metadata?.viewCount ?? video.viewCount;
  const { state, ready } = usePreferences();
  const watched = ready && Object.hasOwn(state.watched, video.id);
  return <article className={`video-card ${compact ? "related-card" : ""} ${watched ? "is-watched" : ""}`} data-video-id={video.id} data-watched={watched ? "" : undefined} data-audio={video.audioLanguage} data-language-selection={video.languageSelectionBasis}>
    <div className="card-image"><Link href={`/watch/${video.id}`} aria-label={`Открыть: ${video.title}`}><Thumbnail key={video.id} card={video} eager={eager} />{(metadata?.durationSeconds ?? video.durationSeconds) !== undefined && <span className="duration">{formatDuration((metadata?.durationSeconds ?? video.durationSeconds)!)}</span>}<WatchedBadge id={video.id} /></Link></div>
    <div className="card-copy"><div className="card-title-row"><h3><Link href={`/watch/${video.id}`}>{video.title}</Link></h3></div><p className="card-channel">{metadata?.channel || video.channel || "Канал не указан в источнике"}</p><p className="card-meta">{cardSourceLine(video)}{views !== undefined && <> · {new Intl.NumberFormat("ru-RU", { notation: "compact", maximumFractionDigits: 1 }).format(views)} просмотров</>}</p></div>
  </article>;
});
export function VideoGrid({ items }: { items: QueryCard[] }) {
  return <div className="video-grid">{items.map((video, index) => <VideoCard key={video.id} video={video} eager={index < 4} />)}</div>;
}
export function ResultCount({ count }: { count: number }) {
  return <p className="result-count" role="status">Видео: <strong>{count.toLocaleString("ru-RU")}</strong></p>;
}
