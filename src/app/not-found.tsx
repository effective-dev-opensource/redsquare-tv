import Link from "next/link";

export default function NotFound() {
  return <section className="empty-state not-found"><p className="eyebrow">404 · Страница не найдена</p><h1>Здесь пока нет ответа</h1><p>Такого материала, темы или подборки нет в видеотеке. Адрес мог измениться; найдите нужное в каталоге.</p><div className="action-row"><Link className="button" href="/">Открыть видеотеку</Link><Link className="button secondary" href="/search">Найти материал</Link></div></section>;
}
