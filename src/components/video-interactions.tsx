"use client";

import { useState } from "react";
import Image from "next/image";
import { usePreferences } from "./preferences";
import { Icon } from "./icon";
import { resolvePlayback, type Playback } from "../lib/playback";

export function Thumbnail({ card, eager = false }: { card: { id: string; playback?: Playback }; eager?: boolean }) {
  const [failed, setFailed] = useState(false);
  const playback = resolvePlayback(card);
  // YouTube midpoint frames (hq2) read better than covers in a dense grid; RUTUBE only offers its cover.
  const src = playback.provider === "youtube" ? `https://i.ytimg.com/vi/${playback.videoId}/hq2.jpg` : playback.posterUrl;
  return <div className="thumbnail">{failed || !src ? <span className="thumbnail-fallback"><Icon name="play" />Кадр недоступен</span> : <Image unoptimized width={480} height={360} src={src} alt="" loading={eager ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />}</div>;
}
export function WatchedButton({ id }: { id: string }) {
  const { state, ready, setWatched } = usePreferences();
  const watched = Object.hasOwn(state.watched, id);
  return <div className="watched-action"><button type="button" disabled={!ready} className={`button ${watched ? "secondary" : ""}`} aria-pressed={ready && watched} onClick={() => setWatched(id, !watched)}>{watched ? "Отметить непросмотренным" : "Я посмотрел"}</button><span className="sr-only" role="status">{ready && watched ? "Просмотр подтверждён" : ""}</span></div>;
}
export function SourceLink({ href, providerName }: { href: string; providerName: string }) {
  return <a className="button secondary youtube-link" href={href} target="_blank" rel="noopener noreferrer" aria-label={`Открыть на ${providerName} (в новой вкладке)`}><Icon name="external" /><span className="source-label">{providerName}</span></a>;
}
export function WatchedBadge({ id }: { id: string }) {
  const { state, ready } = usePreferences();
  return ready && Object.hasOwn(state.watched, id) ? <span className="watched-badge">Просмотрено</span> : null;
}
