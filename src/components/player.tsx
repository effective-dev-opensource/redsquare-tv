"use client";

import { useEffect, useRef, useState } from "react";
import { playerFailure } from "../lib/player-state";
import { Icon } from "./icon";
import { SourceLink, Thumbnail } from "./video-interactions";
import { parseRutubeMessage, type Playback, type ResolvedPlayback } from "../lib/playback";
import { usePreferences } from "./preferences";

type YouTubePlayer = {
  destroy(): void;
  getCurrentTime(): number;
  getPlayerState(): number;
};
type YouTubeAPI = {
  Player: new (element: HTMLIFrameElement, options: {
    events: {
      onReady(): void;
      onStateChange(event: { data: number }): void;
      onError(event: { data: number }): void;
      onAutoplayBlocked(): void;
    };
  }) => YouTubePlayer;
};
declare global {
  interface Window {
    YT?: YouTubeAPI;
    onYouTubeIframeAPIReady?: () => void;
  }
}
let apiPromise: Promise<YouTubeAPI> | null = null;

function loadYouTubeAPI(): Promise<YouTubeAPI> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  const { promise, resolve, reject } = Promise.withResolvers<YouTubeAPI>();
  apiPromise = promise;
  const previous = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = () => {
    previous?.();
    if (window.YT?.Player) resolve(window.YT);
  };
  const script = document.createElement("script");
  script.src = "https://www.youtube.com/iframe_api";
  script.async = true;
  script.onerror = () => { apiPromise = null; reject(new Error("YouTube API unavailable")); };
  document.head.append(script);
  return apiPromise;
}

// `watchId` is the card's stable ID (watched state); `playback` is the provider target that actually plays.
export function Player({ watchId, title, playback, cover }: { watchId: string; title: string; playback: ResolvedPlayback; cover: { id: string; playback?: Playback } }) {
  const { provider, videoId, providerName, sourceUrl } = playback;
  const { state: preferences, ready, setWatched } = usePreferences();
  const watched = Object.hasOwn(preferences.watched, watchId);
  const [completed, setCompleted] = useState(false);
  const restartButton = useRef<HTMLButtonElement>(null);
  const markWatched = useRef(setWatched);
  useEffect(() => { markWatched.current = setWatched; }, [setWatched]);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (attempt === 0) return;
    let disposed = false;
    let player: YouTubePlayer | undefined;
    let poll: number | undefined;
    let receivedState = false;
    const timeout = setTimeout(() => {
      if (!disposed && !receivedState) {
        setState("slow");
        setMessage(`${providerName} отвечает дольше обычного. Проверьте сеть; это ещё не означает, что видео недоступно.`);
      }
    }, 20000);
    // Any genuine end of the main video counts as watched; the end screen offers an undo.
    const finish = () => {
      host.current?.replaceChildren();
      markWatched.current(watchId, true);
      setState("ended");
      setCompleted(true);
    };

    if (provider === "rutube") {
      const iframe = document.createElement("iframe");
      iframe.title = title;
      iframe.referrerPolicy = "strict-origin-when-cross-origin";
      iframe.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      iframe.allowFullscreen = true;
      let advertising = false;
      let progressed = false;
      const receive = (event: MessageEvent) => {
        if (disposed || event.origin !== "https://rutube.ru" || event.source !== iframe.contentWindow) return;
        const message = parseRutubeMessage(event.data);
        if (message.kind === "ignore") return;
        if (message.kind !== "time") { receivedState = true; clearTimeout(timeout); }
        if (message.kind === "ready") {
          setState("ready");
          setMessage(null);
          iframe.contentWindow?.postMessage(JSON.stringify({ type: "player:play", data: {} }), "https://rutube.ru");
        } else if (message.kind === "advertising") {
          advertising = true;
          setState("advertising");
        } else if (message.kind === "content") {
          advertising = false;
        } else if (message.kind === "state" && message.state) {
          if (message.state === "ended") { if (!advertising && progressed) finish(); return; }
          setState(advertising ? "advertising" : message.state);
          setMessage(null);
        } else if (message.kind === "time" && !advertising && message.time !== undefined) {
          if (message.time > 0) progressed = true;
          setSeconds(message.time);
        } else if (message.kind === "complete") {
          if (!advertising) finish();
        } else if (message.kind === "error") {
          setState("playback");
          setMessage("RUTUBE сообщил об ошибке воспроизведения. Повторите запуск или откройте оригинальную публикацию; доступность зависит от источника, браузера и сети.");
        }
      };
      window.addEventListener("message", receive);
      iframe.src = `https://rutube.ru/play/embed/${videoId}/?autoplay=true`;
      host.current?.replaceChildren(iframe);
      return () => {
        disposed = true;
        clearTimeout(timeout);
        window.removeEventListener("message", receive);
        iframe.remove();
      };
    }

    loadYouTubeAPI().then((api) => {
      if (disposed || !host.current) return;
      const iframe = document.createElement("iframe");
      const url = new URL(`https://www.youtube-nocookie.com/embed/${videoId}`);
      url.search = new URLSearchParams({ enablejsapi: "1", origin: window.location.origin, playsinline: "1", autoplay: "1", rel: "0" }).toString();
      iframe.src = url.toString();
      iframe.title = title;
      iframe.referrerPolicy = "strict-origin-when-cross-origin";
      iframe.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      iframe.allowFullscreen = true;
      host.current.replaceChildren(iframe);
      player = new api.Player(iframe, {
        events: {
          onReady: () => {
            if (disposed) return;
            poll = window.setInterval(() => {
              if (!disposed && player) setSeconds(player.getCurrentTime());
            }, 1000);
          },
          onStateChange: ({ data }) => {
            if (disposed) return;
            receivedState = true;
            clearTimeout(timeout);
            setState(({ "-1": "ready", "0": "ended", "1": "playing", "2": "paused", "3": "buffering", "5": "ready" } as Record<string, string>)[String(data)] ?? "ready");
            setMessage(null);
            if (data === 0) {
              window.clearInterval(poll);
              // A separate end screen must not obscure YouTube's iframe or controls.
              player?.destroy();
              player = undefined;
              finish();
            }
          },
          onError: ({ data }) => {
            if (disposed) return;
            receivedState = true;
            clearTimeout(timeout);
            const failure = playerFailure(data);
            setState(failure.kind);
            setMessage(failure.message);
          },
          onAutoplayBlocked: () => {
            if (disposed) return;
            receivedState = true;
            clearTimeout(timeout);
            setState("blocked");
            setMessage("Браузер остановил автоматический запуск. Нажмите кнопку воспроизведения внутри плеера YouTube.");
          },
        },
      });
    }).catch(() => {
      if (!disposed) {
        clearTimeout(timeout);
        setState("network");
        setMessage("Не удалось подключить плеер YouTube. Проверьте сеть или откройте оригинальную публикацию.");
      }
    });
    return () => {
      disposed = true;
      clearTimeout(timeout);
      window.clearInterval(poll);
      player?.destroy();
    };
  }, [attempt, videoId, title, provider, providerName, watchId]);

  useEffect(() => { if (completed) restartButton.current?.focus(); }, [completed]);
  const start = () => { setCompleted(false); setState("loading"); setMessage(null); setSeconds(0); setAttempt((value) => value + 1); };
  return <div className="player" data-player-state={state} data-current-time={seconds}>
    <div className="player-surface">
      {completed ? <div className="completion-surface">
        <Thumbnail card={cover} eager />
        <div className="completion-scrim">
          <div className="completion-prompt" role="group" aria-labelledby="completion-title" aria-live="polite">
            <h2 id="completion-title">{!ready || watched ? <><span className="completion-check" aria-hidden="true">✓</span> Видео просмотрено</> : "Отметка снята"}</h2>
            <p>{!ready || watched ? "Мы отметили его на главной, чтобы вы к нему случайно не возвращались." : "Видео снова считается непросмотренным."}</p>
            <div className="completion-actions"><button ref={restartButton} className="button small" type="button" onClick={start}>Смотреть снова</button>{ready && <button className="button secondary small" type="button" onClick={() => setWatched(watchId, !watched)}>{watched ? "Отменить отметку" : "Отметить просмотренным"}</button>}</div>
          </div>
        </div>
      </div> : attempt === 0 ? <button className="player-poster" onClick={start} aria-label={`Смотреть: ${title}`}>
        <Thumbnail card={cover} eager />
        <span className="player-start-icon"><Icon name="play" /></span><span>Смотреть на сайте</span>
        <small>Подключится плеер {providerName}. Доступность зависит от вашей сети.</small>
      </button> : <div ref={host} className="player-host" />}
    </div>
    <p className="player-status" role="status">{state === "loading" ? `Подключаем ${providerName}…` : state === "ready" && provider === "rutube" ? "Нажмите воспроизведение внутри плеера, если видео не запустилось." : state === "advertising" ? "Реклама видеоплатформы" : state === "playing" ? "Видео воспроизводится" : state === "paused" ? "Пауза" : state === "ended" ? "Воспроизведение завершено" : state === "buffering" ? "Буферизация…" : ""}</p>
    {message && <div className="player-feedback" role="status"><p>{message}</p><div className="player-feedback-actions"><button type="button" className="button" onClick={start}>Повторить запуск</button><SourceLink href={sourceUrl} providerName={providerName} /></div></div>}
  </div>;
}
