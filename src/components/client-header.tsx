"use client";
import Link from "next/link";
import { LOCALE_NAMES, LOCALES } from "@/i18n/locales";
import { useUi } from "@/i18n/provider";
import { Mark } from "./ui";

export function ClientHeader() {
  const { locale, setLocale } = useUi();
  return (
    <header className="print:hidden">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-surface focus:p-3">Aller au contenu</a>
      <div className="border-b border-line bg-surface shadow-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2.5 sm:px-6">
          <Link href="/c/airtel" className="mr-auto rounded-ctl"><Mark /></Link>
          <div role="group" aria-label="Langue / Harshe" className="flex rounded-full bg-brand-tint p-1">
            {LOCALES.map((l) => (
              <button key={l} type="button" lang={l} aria-pressed={l === locale} onClick={() => setLocale(l)}
                className={`min-h-9 rounded-full px-2.5 text-sm font-semibold ${l === locale ? "bg-brand text-white" : "text-brand-dark hover:bg-white/70"}`}>{LOCALE_NAMES[l]}</button>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
}
