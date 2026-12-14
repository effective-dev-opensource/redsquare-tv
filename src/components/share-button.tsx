"use client";

import { useEffect, useRef, useState } from "react";
import { shareOrCopy, watchUrl } from "../lib/share";

function fallbackCopy(text: string): boolean {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.setAttribute("aria-hidden", "true");
  area.style.position = "fixed";
  area.style.top = "0";
  area.style.left = "-9999px";
  area.style.opacity = "0";
  document.body.appendChild(area);
  try {
    area.select();
    area.setSelectionRange(0, text.length);
    return document.execCommand("copy");
  } finally {
    document.body.removeChild(area);
  }
}

export function ShareButton({ id, title }: { id: string; title: string }) {
  const [status, setStatus] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function onClick() {
    const nav = typeof navigator === "undefined" ? undefined : navigator;
    const result = await shareOrCopy(
      { title, url: watchUrl(window.location.origin, id) },
      {
        share: nav && typeof nav.share === "function" ? (d) => nav.share(d) : undefined,
        canShare: nav && typeof nav.canShare === "function" ? (d) => nav.canShare(d) : undefined,
        writeText: nav?.clipboard && typeof nav.clipboard.writeText === "function" ? (t) => nav.clipboard.writeText(t) : undefined,
        fallbackCopy,
      },
    );
    if (result === "copied" || result === "failed") {
      setStatus(result === "copied" ? "Ссылка скопирована" : "Не удалось скопировать ссылку");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setStatus(""), 2000);
    }
  }

  return (
    <>
      {/* Round icon-only button, like YouTube's share; the accessible name and tooltip carry the label. */}
      <button type="button" className="button secondary share-button" aria-label="Поделиться ссылкой на видео" title="Поделиться" onClick={onClick}>
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M14 4.5 21 11l-7 6.5V14c-5.5 0-8.6 1.7-11 5.5 1-6.2 4.5-10.3 11-11V4.5Z" /></svg>
      </button>
      <span className="share-status" role="status" aria-live="polite">{status}</span>
    </>
  );
}
