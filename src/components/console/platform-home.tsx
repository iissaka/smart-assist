"use client";
import { Building2, CreditCard, FileX2, Inbox, MessageCircleQuestion, MessagesSquare, PhoneCall, RefreshCw, ScrollText, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { JournalLine } from "@/server/platform/journal";
import type { PlatformHome } from "@/server/platform/overview";
import { ColumnChart } from "../space/column-chart";
import { HealthBadge } from "./health-badge";

export type HomeTarget = "entreprises" | "abonnements" | "demandes" | "journal";
const n = (v: number) => v.toLocaleString("fr-FR");
const s = (v: number, one: string, many: string) => `${n(v)} ${v > 1 ? many : one}`;
const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const long = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
export const when = (d: Date) => new Date(d).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Niamey" });

/** Tableau de bord de l'administration générale : toutes les entreprises d'un coup d'œil. */
export function PlatformHomeView({ home, recent, go }: { home: PlatformHome; recent: JournalLine[]; go: (v: HomeTarget) => void }) {
  const kpis: { label: string; value: string; sub: string; icon: LucideIcon; tone: string }[] = [
    { label: "Revenus du mois", value: `${n(home.revenueMonth)} FCFA`, sub: "paiements notés ce mois", icon: Wallet, tone: "is-green" },
    { label: "Entreprises actives", value: n(home.active), sub: home.suspended ? s(home.suspended, "suspendue", "suspendues") : "aucune suspendue", icon: Building2, tone: "is-blue" },
    { label: "Conversations", value: n(home.chats), sub: "30 derniers jours", icon: MessagesSquare, tone: "is-violet" },
    { label: "À renouveler", value: n(home.renew), sub: "abonnements bientôt finis ou expirés", icon: RefreshCw, tone: "is-amber" },
  ];
  type Todo = { key: string; count: number; text: string; to: HomeTarget; icon: LucideIcon };
  const todo = ([
    { key: "demandes", count: home.todo.requests, text: s(home.todo.requests, "demande de chat en attente", "demandes de chat en attente"), to: "demandes", icon: Inbox },
    { key: "abonnements", count: home.todo.renew, text: s(home.todo.renew, "abonnement à renouveler", "abonnements à renouveler"), to: "abonnements", icon: CreditCard },
    { key: "fichiers", count: home.todo.noFile, text: s(home.todo.noFile, "entreprise sans fichier", "entreprises sans fichier"), to: "entreprises", icon: FileX2 },
    { key: "questions", count: home.todo.missed, text: s(home.todo.missed, "question sans réponse (30 jours)", "questions sans réponse (30 jours)"), to: "entreprises", icon: MessageCircleQuestion },
    { key: "rappels", count: home.todo.leads, text: s(home.todo.leads, "client à rappeler dans les entreprises", "clients à rappeler dans les entreprises"), to: "entreprises", icon: PhoneCall },
  ] satisfies Todo[]).filter((t) => t.count > 0);
  return (
    <div className="d-flex flex-column gap-4">
      <div className="row g-3">
        {kpis.map(({ label, value, sub, icon: Icon, tone }) => (
          <div key={label} className="col-6 col-xl-3">
            <div className="card h-100"><div className="card-body d-flex gap-3 align-items-start">
              <span aria-hidden className={`icon-tile d-none d-sm-grid ${tone}`}><Icon size={20} /></span>
              <div className="min-w-0"><div className="small text-body-secondary">{label}</div><div className="kpi mt-1" data-testid={`kpi-${label}`}>{value}</div><div className="small text-body-secondary mt-1">{sub}</div></div>
            </div></div>
          </div>
        ))}
      </div>
      <div className="row g-4">
        <div className="col-xl-8 min-w-0">
          <div className="card h-100">
            <div className="card-header"><h2 className="h6 mb-0">Conversations par jour, 30 derniers jours</h2></div>
            <div className="card-body">
              <ColumnChart label="Nombre de conversations par jour, toutes entreprises, sur les 30 derniers jours" unit={["conversation", "conversations"]} every={5}
                items={home.daily.map((d) => ({ key: d.day, label: long(d.day), short: short(d.day), value: d.chats }))} />
            </div>
          </div>
        </div>
        <div className="col-xl-4 min-w-0">
          <div className="card h-100">
            <div className="card-header d-flex align-items-center gap-2"><h2 className="h6 mb-0 me-auto">À faire</h2>{todo.length > 0 && <span className="badge rounded-pill text-bg-danger">{todo.length}</span>}</div>
            {todo.length ? (
              <ul className="list-group list-group-flush">
                {todo.map((t) => (
                  <li key={t.key} className="list-group-item p-0" data-testid={`todo-${t.key}`}>
                    <button type="button" className="btn btn-link text-body text-decoration-none w-100 text-start d-flex justify-content-start align-items-center gap-3 px-3 py-3" onClick={() => go(t.to)}>
                      <span aria-hidden className="icon-tile is-sm is-red flex-shrink-0"><t.icon size={17} /></span><span className="fw-semibold">{t.text}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <div className="card-body text-body-secondary" data-testid="todo-rien">Tout est à jour.</div>}
          </div>
        </div>
      </div>
      <div className="row g-4">
        <div className="col-xl-7 min-w-0">
          <div className="card h-100">
            <div className="card-header d-flex align-items-center"><h2 className="h6 mb-0 me-auto">Entreprises les plus actives</h2><button type="button" className="btn btn-white btn-sm" onClick={() => go("entreprises")}>Toutes</button></div>
            {home.top.length ? (
              <ul className="list-group list-group-flush">
                {home.top.map((c) => (
                  <li key={c.slug} className="list-group-item d-flex flex-wrap align-items-center gap-2 py-3" data-testid="top-company">
                    <Link href={`/plateforme/${c.slug}`} className="fw-semibold text-body me-auto">{c.name}</Link>
                    <HealthBadge health={c.health} />
                    <span className="small text-body-secondary text-nowrap" style={{ minWidth: "8.5rem", textAlign: "right" }}>{s(c.chats, "conversation", "conversations")}</span>
                  </li>
                ))}
              </ul>
            ) : <div className="card-body text-body-secondary">Aucune entreprise pour l&apos;instant.</div>}
          </div>
        </div>
        <div className="col-xl-5 min-w-0">
          <div className="card h-100">
            <div className="card-header d-flex align-items-center"><h2 className="h6 mb-0 me-auto">Dernières actions</h2><button type="button" className="btn btn-white btn-sm" onClick={() => go("journal")}><ScrollText aria-hidden size={15} />Tout le journal</button></div>
            {recent.length ? (
              <ul className="list-group list-group-flush">
                {recent.map((l) => (
                  <li key={l.id} className="list-group-item py-3">
                    <div className="d-flex gap-2"><span className="fw-semibold me-auto">{l.label}</span><span className="small text-body-secondary text-nowrap">{when(l.at)}</span></div>
                    <div className="small text-body-secondary">{l.who}{l.company ? ` · ${l.company.name}` : ""}{l.detail ? ` · ${l.detail}` : ""}</div>
                  </li>
                ))}
              </ul>
            ) : <div className="card-body text-body-secondary">Aucune action pour l&apos;instant.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
