"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <section className="error-state" role="alert"><p className="eyebrow">Не удалось открыть страницу</p><h1>Что-то пошло не так</h1><p>Попробуйте загрузить страницу ещё раз. Если ошибка повторяется, вернитесь к каталогу.</p><div className="action-row"><button type="button" className="button" onClick={reset}>Попробовать ещё раз</button><Link className="button secondary" href="/">К видеотеке</Link></div></section>;
}
