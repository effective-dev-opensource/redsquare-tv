import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PreferencesProvider } from "../components/preferences";
import { AppShell } from "../components/app-shell";
import { STORAGE_KEY, LEGACY_STORAGE_KEY } from "../lib/local-state";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "RedSquare TV — время разобраться", template: "%s · RedSquare TV" },
  description: "Редакционная видеотека: инженерия, космос, наука и фильмы про IT. Лекции и фильмы с контекстом.",
};
// Reads only the public app preference key; no external requests or analytics.
const themeScript = `try{var v=JSON.parse(localStorage.getItem(${JSON.stringify(STORAGE_KEY)})||localStorage.getItem(${JSON.stringify(LEGACY_STORAGE_KEY)})||'null');var t=v&&[1,2].includes(v.version)&&['light','dark','system'].includes(v.theme)?v.theme:'system';var d=t==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):t;document.documentElement.dataset.theme=d;document.documentElement.style.colorScheme=d}catch{document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}`;
export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="ru" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head><body><PreferencesProvider><AppShell>{children}</AppShell></PreferencesProvider></body></html>;
}
