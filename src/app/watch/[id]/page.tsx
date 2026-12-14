import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { getCard, getDetail, getRelated, resolveLegacyId } from "../../../lib/catalog-server";
import { cardSourceLine } from "../../../lib/catalog-types";
import { VideoCard } from "../../../components/catalog";
import { formatDuration } from "../../../lib/format";
import { SourceLink, WatchedButton } from "../../../components/video-interactions";
import { resolvePlayback } from "../../../lib/playback";
import { Player } from "../../../components/player";
import { ShareButton } from "../../../components/share-button";

type Props = { params: Promise<{ id: string }> };
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const requested = (await params).id;
  const video = getCard(resolveLegacyId(requested) ?? requested);
  return { title: video?.title ?? "Материал не найден", description: video?.summary };
}
export default async function Watch({ params }: Props) {
  const requested = (await params).id;
  const redirected = resolveLegacyId(requested);
  if (redirected && redirected !== requested) permanentRedirect(`/watch/${redirected}`);
  const video = getCard(requested);
  if (!video) notFound();
  const [detail, related] = await Promise.all([getDetail(video.id), getRelated(video.id)]);
  const metadata = video.metadata;
  const playback = resolvePlayback(video);
  const { sourceUrl, providerName } = playback;
  const duration = metadata?.durationSeconds ?? video.durationSeconds;
  const views = metadata?.viewCount ?? video.viewCount;
  const hackerTube = !video.source || (video.source === "film" && video.recommenders + video.citations > 0);
  const unavailable = metadata?.status === "not-returned" || metadata?.embeddable === false;
  return <article className="watch-v2">
    <div className="watch-primary watch-main">
      {unavailable ? <section className="player-error" role="status"><h2>Встроенный просмотр недоступен</h2><p>{metadata?.status === "not-returned" ? "YouTube API не вернул это видео. Причина не установлена; проверьте оригинальную публикацию." : "YouTube сообщает, что встроенное воспроизведение запрещено."}</p><a className="button secondary" href={sourceUrl} target="_blank" rel="noopener noreferrer">Проверить на YouTube</a></section> : <Player key={video.id} watchId={video.id} title={video.title} playback={playback} cover={{ id: video.id, playback: video.playback }} />}
      <header className="watch-title"><h1>{video.title}</h1><p className="watch-channel">{metadata?.channel || video.channel || "Канал не указан в источнике"}</p><div className="watch-source-meta"><span>{cardSourceLine(video)}</span>{duration !== undefined && <span>{formatDuration(duration)}</span>}{metadata?.publishedAt && <time dateTime={metadata.publishedAt}>{new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium" }).format(new Date(metadata.publishedAt))}</time>}{views !== undefined && <span>{views.toLocaleString("ru-RU")} просмотров YouTube</span>}</div></header>
      <div className="watch-actions"><WatchedButton id={video.id} /><SourceLink href={sourceUrl} providerName={providerName} /><ShareButton id={video.id} title={video.title} /></div>
      <section className="watch-description"><h2>О видео</h2><p>{detail?.description || video.summary || "Описание отсутствует в источнике."}</p>{detail?.why && detail.why !== detail.description && <p>{detail.why}</p>}</section>
      {detail?.habr && <section className="hn-evidence" aria-labelledby="habr-title"><h2 id="habr-title">Упоминается на Хабре</h2>{detail.habr.articles.map((article) => <article className="hn-mention" key={article.id}><div className="hn-mention-meta"><a href={article.url} target="_blank" rel="noopener noreferrer">{article.title}</a><span>Рейтинг статьи: {article.score.toLocaleString("ru-RU")}</span></div></article>)}</section>}
      {detail?.curated && <section className="curated-evidence" aria-labelledby="curated-title"><h2 id="curated-title">Комментарии с YouTube</h2><p className="muted">Почему в подборке: русскоязычный ролик{typeof detail.curated.viewCount === "number" && `, ${detail.curated.viewCount.toLocaleString("ru-RU")} просмотров`}{typeof detail.curated.likeCount === "number" && `, ${detail.curated.likeCount.toLocaleString("ru-RU")} лайков`}{typeof detail.curated.commentCount === "number" && `, ${detail.curated.commentCount.toLocaleString("ru-RU")} комментариев`}. Канал: {detail.curated.channelUrl ? <a href={detail.curated.channelUrl} target="_blank" rel="noopener noreferrer">{video.channel}</a> : video.channel}.</p>{detail.curated.comments.map((comment, index) => <article className="hn-mention yt-comment" key={index}><div className="hn-mention-meta"><a href={`https://www.youtube.com/watch?v=${video.id}`} target="_blank" rel="noopener noreferrer">{comment.author || "YouTube"}</a>{comment.likeCount > 0 && <span>{comment.likeCount.toLocaleString("ru-RU")} лайков</span>}</div><p>{comment.text}</p></article>)}</section>}
      {detail && detail.mentions.length > 0 && <section className="hn-evidence" aria-labelledby="hn-title"><h2 id="hn-title">Обсуждения Hacker News</h2><p className="muted">Рекомендации и цитирования показаны отдельно. Упоминание не означает положительную оценку.</p>{detail.mentions.map((mention, index) => <article className="hn-mention" key={`${mention.url}-${index}`}><div className="hn-mention-meta"><a href={mention.url} target="_blank" rel="noopener noreferrer">{mention.author || "Hacker News"}</a>{mention.date && <time dateTime={mention.date}>{mention.date.slice(0, 10)}</time>}<span>{mention.recommendation ? "Рекомендация" : "Цитирование"}</span></div><p>{mention.text}</p></article>)}</section>}
      <p className="watch-note">{hackerTube ? <>Каталог и контекст: <a href={`https://hackertube.org/watch/${video.id}`} target="_blank" rel="noopener noreferrer">HackerTube</a>. </> : null}Просмотр передаёт запрос {providerName}; реклама и доступность зависят от источника и сети. Отметки хранятся только в этом браузере.</p>
    </div>
    <aside className="related-videos watch-sidebar" aria-labelledby="related-title"><h2 id="related-title">Связанные видео</h2>{related.length ? <div className="related-list">{related.map((item) => <VideoCard key={item.id} video={item} compact />)}</div> : <p className="muted">В каталоге пока нет связанных видео.</p>}</aside>
  </article>;
}
