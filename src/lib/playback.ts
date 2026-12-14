// Client-safe playback resolution. A card's stable `id` never changes; `playback` only redirects the player.
export type Provider = "youtube" | "rutube";
export type Playback = { provider: Provider; videoId: string; thumbnailUrl?: string };
export type ResolvedPlayback = Playback & { providerName: string; sourceUrl: string; posterUrl?: string };

const youtubeId = /^[A-Za-z0-9_-]{11}$/;
const rutubeId = /^[0-9a-f]{32}$/;
const rutubeThumbnailHosts = new Set(["pic.rtbcdn.ru", "pic.rutube.ru"]);

export function isTrustedRutubeThumbnail(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && rutubeThumbnailHosts.has(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function isValidPlayback(value: unknown): value is Playback {
  if (!value || typeof value !== "object") return false;
  const playback = value as Record<string, unknown>;
  if (playback.provider === "youtube") return typeof playback.videoId === "string" && youtubeId.test(playback.videoId) && playback.thumbnailUrl === undefined;
  if (playback.provider === "rutube") return typeof playback.videoId === "string" && rutubeId.test(playback.videoId) && isTrustedRutubeThumbnail(playback.thumbnailUrl);
  return false;
}

export function resolvePlayback(card: { id: string; playback?: Playback }): ResolvedPlayback {
  const playback = card.playback ?? { provider: "youtube" as const, videoId: card.id };
  if (playback.provider === "rutube") {
    return { ...playback, providerName: "RUTUBE", sourceUrl: `https://rutube.ru/video/${playback.videoId}/`, posterUrl: playback.thumbnailUrl };
  }
  return { provider: "youtube", videoId: playback.videoId, providerName: "YouTube", sourceUrl: `https://www.youtube.com/watch?v=${playback.videoId}`, posterUrl: `https://i.ytimg.com/vi/${playback.videoId}/hqdefault.jpg` };
}

export type RutubeEvent = { kind: "ready" | "advertising" | "content" | "state" | "time" | "complete" | "error" | "ignore"; state?: string; time?: number; advertising?: boolean };

// Parses one RUTUBE embed postMessage payload; unknown shapes are ignored rather than trusted.
export function parseRutubeMessage(raw: unknown): RutubeEvent {
  let payload: unknown = raw;
  if (typeof raw === "string") {
    try { payload = JSON.parse(raw); } catch { return { kind: "ignore" }; }
  }
  if (!payload || typeof payload !== "object" || typeof (payload as { type?: unknown }).type !== "string") return { kind: "ignore" };
  const { type } = payload as { type: string };
  const rawData = (payload as { data?: unknown }).data;
  const data = rawData && typeof rawData === "object" ? rawData as Record<string, unknown> : {};
  if (type === "player:ready") return { kind: "ready" };
  if (type === "player:rollState") return data.state === "play" ? { kind: "advertising", advertising: true } : { kind: "content", advertising: false };
  if (type === "player:changeState" && typeof data.state === "string") {
    const state = ({ playing: "playing", play: "playing", paused: "paused", pause: "paused", stopped: "ended", completed: "ended", buffering: "buffering", seeking: "buffering" } as Record<string, string>)[data.state];
    return state ? { kind: "state", state } : { kind: "ignore" };
  }
  if (type === "player:currentTime") {
    const time = data.time ?? data.currentTime;
    return typeof time === "number" && Number.isFinite(time) && time >= 0 ? { kind: "time", time } : { kind: "ignore" };
  }
  if (type === "player:playComplete") return { kind: "complete" };
  if (type === "player:error") return { kind: "error" };
  return { kind: "ignore" };
}
