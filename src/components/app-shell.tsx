"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./icon";
import { usePreferences } from "./preferences";
import { HeaderSearch } from "./header-search";

const navigation: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Все видео", icon: "home" },
  { href: "/categories/engineering", label: "Программная инженерия", icon: "grid" },
  { href: "/categories/space", label: "Космос", icon: "play" },
  { href: "/categories/science", label: "Научпоп", icon: "info" },
  { href: "/categories/films", label: "Фильмы про IT", icon: "collection" },
];
function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return <nav aria-label="Основная навигация">{navigation.map(({ href, label, icon }) => {
    const active = href === pathname || (href !== "/" && pathname.startsWith(href + "/"));
    return <Link key={href} href={href} onClick={onNavigate} className={`nav-link ${active ? "active" : ""}`} aria-current={active ? "page" : undefined}><Icon name={icon} /><span>{label}</span></Link>;
  })}</nav>;
}
export function AppShell({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  const { state, ready, setTheme, toggleMenu, storageError } = usePreferences();
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeMenu = () => dialog.current?.close();
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const unlock = () => { document.body.style.overflow = ""; setMenuOpen(false); menuButton.current?.focus(); };
    const viewport = window.matchMedia("(max-width: 850px)");
    const onResize = () => { setMobile(viewport.matches); if (!viewport.matches) element.close(); };
    const frame = requestAnimationFrame(onResize);
    element.addEventListener("close", unlock);
    viewport.addEventListener("change", onResize);
    return () => { cancelAnimationFrame(frame); element.removeEventListener("close", unlock); viewport.removeEventListener("change", onResize); document.body.style.overflow = ""; };
  }, []);
  useEffect(() => { dialog.current?.close(); }, [pathname]);
  useEffect(() => {
    const content = document.getElementById("main-content");
    if (!content) return;
    // Keep streamed loading UI from collapsing the current scroll range.
    const observer = new ResizeObserver(([entry]) => {
      if (entry && !content.querySelector(".route-loading")) content.style.setProperty("--route-content-height", `${entry.contentRect.height}px`);
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, []);
  return <>
    <a className="skip-link" href="#main-content">Перейти к содержимому</a>
    <header className="masthead">
      <button ref={menuButton} className="icon-button menu-toggle" type="button" disabled={!ready} aria-label="Переключить меню" aria-expanded={mobile ? menuOpen : ready && !state.menuCollapsed} aria-controls={mobile ? "mobile-navigation" : "desktop-navigation"} aria-haspopup={mobile ? "dialog" : undefined} onClick={() => {
        if (window.matchMedia("(max-width: 850px)").matches) {
          if (dialog.current?.open) closeMenu();
          else { dialog.current?.showModal(); document.body.style.overflow = "hidden"; setMenuOpen(true); }
        } else toggleMenu();
      }}><Icon name="menu" /></button>
      <Link href="/" className="brand" aria-label="RedSquare TV: на главную"><span aria-hidden="true">RedSquare <span className="brand-accent">TV</span></span></Link>
      <HeaderSearch />
      <button className="icon-button appearance-link" type="button" disabled={!ready} aria-label="Переключить светлую и тёмную тему" onClick={() => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark")}><Icon name="sun" /></button>
    </header>
    <aside id="desktop-navigation" className={`desktop-rail ${state.menuCollapsed ? "compact" : ""}`}><Navigation /></aside>
    <dialog id="mobile-navigation" ref={dialog} className="mobile-dialog" aria-labelledby="menu-title" onClick={(event) => { if (event.target === event.currentTarget) closeMenu(); }}><div className="dialog-content"><div className="dialog-heading"><h2 id="menu-title">RedSquare <span className="brand-accent">TV</span></h2><button className="icon-button" onClick={closeMenu} aria-label="Закрыть меню"><Icon name="close" /></button></div><Navigation onNavigate={closeMenu} /></div></dialog>
    <div className={`main-wrap ${state.menuCollapsed ? "compact" : ""}`}><main id="main-content" tabIndex={-1}>{storageError && <aside className="storage-notice" role="status"><strong>Данные могут не сохраниться.</strong> {storageError}</aside>}{children}</main><footer className="site-footer"><span>RedSquare TV · видео воспроизводятся с YouTube и RUTUBE · отметки просмотра хранятся в этом браузере</span><span>Каталог: <a href="https://hackertube.org" target="_blank" rel="noopener noreferrer">HackerTube</a> · <a href="https://huggingface.co/datasets/open-index/hacker-news" target="_blank" rel="noopener noreferrer">open-index/hacker-news</a></span></footer></div>
  </>;
}
