"use client";
import { PanelLeft, ShieldCheck, SquarePen, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { LOCALE_NAMES, LOCALES, type Locale } from "@/i18n/locales";
import { useUi } from "@/i18n/provider";
import { api } from "@/lib/api";
import type { ConversationItem } from "@/server/conversation/service";
import type { ChatCompany } from "./chat";
import { CompanyMark } from "./company-mark";

/** Colonne de gauche : nouvelle conversation, historique de cet appareil, langue et données. */
export function ChatSidebar({ company, demo, embedded = false, current, refresh, onNew, onOpen, onErased, onHide, onLocale }: {
  company: ChatCompany; demo: boolean; embedded?: boolean; current: string | null; refresh: string; onNew: () => void; onOpen: (id: string) => void; onErased: (id: string) => void; onHide: () => void; onLocale: (l: Locale) => void;
}) {
  const { t, locale } = useUi();
  const [items, setItems] = useState<ConversationItem[] | null>(null);
  const [sure, setSure] = useState<string | null>(null);
  // L'instant de référence change avec la liste, pas à chaque affichage.
  const [now, setNow] = useState(0);
  useEffect(() => {
    let live = true;
    api<ConversationItem[]>(`/api/conversations?entreprise=${company.slug}`).then((list) => { if (live) { setItems(list); setNow(Date.now()); } }, () => {});
    return () => { live = false; };
  }, [company.slug, refresh]);

  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const group = (c: ConversationItem) => { const at = new Date(c.at).getTime(); return at >= midnight ? "today" : at >= midnight - 6 * 86_400_000 ? "week" : "older"; };
  const erase = async (id: string) => {
    setSure(null);
    try { await api(`/api/conversations/${id}`, { action: "erase" }); } catch { return; }
    setItems((list) => list?.filter((c) => c.id !== id) ?? null);
    onErased(id);
  };
  const row = "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px]";
  return (
    <div className="flex h-full flex-col bg-canvas">
      <div className="flex items-center justify-between gap-2 px-3 pb-2 pt-3">
        <CompanyMark company={company} />
        <button type="button" onClick={onHide} aria-label={t("hide_menu")} title={t("hide_menu")} className="grid size-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-line hover:text-ink"><PanelLeft aria-hidden className="size-5" /></button>
      </div>
      <div className="px-3"><button type="button" onClick={onNew} className={`${row} font-semibold hover:bg-line`}><SquarePen aria-hidden className="size-5" />{t("new_chat")}</button></div>
      <nav aria-label={t("history")} className="mt-2 min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {items?.length === 0 && <p className="px-3 py-2 text-[15px] text-muted">{t("no_history")}</p>}
        {(["today", "week", "older"] as const).map((g) => {
          const list = items?.filter((c) => group(c) === g) ?? [];
          return list.length > 0 && (
            <section key={g} className="mt-3">
              <h2 className="px-3 pb-1 text-sm font-semibold text-muted">{t(g)}</h2>
              <ul>
                {list.map((c) => (
                  <li key={c.id} className={`group flex items-center rounded-xl ${c.id === current ? "bg-line" : "hover:bg-line"}`}>
                    <button type="button" aria-current={c.id === current ? "true" : undefined} onClick={() => onOpen(c.id)} title={c.title} className="min-h-11 min-w-0 flex-1 truncate rounded-xl pl-3 text-left text-[15px]">{c.title}</button>
                    {sure === c.id
                      ? <button type="button" autoFocus onClick={() => void erase(c.id)} onBlur={() => setSure(null)} className="min-h-11 shrink-0 rounded-xl px-3 text-sm font-bold text-brand-dark">{t("erase_sure")}</button>
                      : <button type="button" onClick={() => setSure(c.id)} aria-label={`${t("erase_chat")} : ${c.title}`} className="grid size-11 shrink-0 place-items-center rounded-xl text-muted hover:text-brand-dark focus-visible:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100"><Trash2 aria-hidden className="size-4" /></button>}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </nav>
      <div className="space-y-1 border-t border-line p-3">
        {company.engine === "visits" && (
          <div role="group" aria-label="Langue / Harshe" className="flex rounded-full bg-line p-1">
            {LOCALES.map((l) => <button key={l} type="button" lang={l} aria-pressed={l === locale} onClick={() => onLocale(l)} className={`min-h-9 flex-1 rounded-full px-3 text-sm font-semibold ${l === locale ? "bg-surface shadow-card" : "text-muted hover:text-ink"}`}>{LOCALE_NAMES[l]}</button>)}
          </div>
        )}
        <Link href={company.engine === "visits" ? "/confidentialite" : `/c/${company.slug}/donnees`} {...(embedded ? { target: "_blank", rel: "noreferrer" } : {})} className={`${row} text-muted hover:bg-line hover:text-ink`}><ShieldCheck aria-hidden className="size-5" />{t("nav_privacy")}</Link>
        {demo && <Link href="/demo" className={`${row} text-muted hover:bg-line hover:text-ink`}>{t("nav_demo")}</Link>}
      </div>
    </div>
  );
}
