"use client";
import { CheckCircle2, CreditCard, MessageCircleQuestion, MessagesSquare, PhoneCall, TriangleAlert, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { SpaceHome } from "@/server/space/service";
import { day, STATUS, SubBadge } from "../console/billing-labels";
import { ColumnChart } from "./column-chart";

const PERIODS = [["day", "Aujourd'hui"], ["week", "7 jours"], ["month", "30 jours"]] as const;
type Period = (typeof PERIODS)[number][0];
const n = (v: number) => v.toLocaleString("fr-FR");
const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const long = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** Tableau de bord de l'entreprise : chiffres de la période choisie, courbe de 30 jours, à faire, abonnement. */
export function HomeView({ home }: { home: Omit<SpaceHome, "company"> }) {
  const [period, setPeriod] = useState<Period>("week");
  const f = home.periods[period];
  const kpis: { label: string; value: string; sub: string; icon: LucideIcon; tone: string }[] = [
    { label: "Conversations", value: n(f.chats), sub: "clients qui ont écrit", icon: MessagesSquare, tone: "is-blue" },
    { label: "Questions posées", value: n(f.questions), sub: "messages des clients", icon: MessageCircleQuestion, tone: "is-violet" },
    { label: "Réponses trouvées", value: f.answered === null ? "—" : `${f.answered} %`, sub: "des questions", icon: CheckCircle2, tone: "is-green" },
    { label: "Sans réponse", value: n(f.missed), sub: "pendant la période", icon: TriangleAlert, tone: "is-amber" },
  ];
  const todo = [
    { href: "/espace/questions", label: "Questions à traiter", count: home.open.questions, hint: "Répondez une fois : le chat retient.", icon: MessageCircleQuestion },
    { href: "/espace/demandes", label: "Clients à rappeler", count: home.open.leads, hint: "Ils ont laissé leur numéro.", icon: PhoneCall },
  ];
  return (
    <div className="d-flex flex-column gap-4">
      <div className="d-flex flex-wrap align-items-center gap-2">
        <span className="small text-body-secondary me-1" id="periode">Période :</span>
        <div className="btn-group" role="group" aria-labelledby="periode">
          {PERIODS.map(([k, label]) => <button key={k} type="button" className={`btn btn-sm ${period === k ? "btn-primary" : "btn-white"}`} aria-pressed={period === k} onClick={() => setPeriod(k)}>{label}</button>)}
        </div>
      </div>
      <div className="row g-3">
        {kpis.map(({ label, value, sub, icon: Icon, tone }) => (
          <div key={label} className="col-6 col-xl-3">
            <div className="card h-100"><div className="card-body d-flex gap-3 align-items-start">
              <span aria-hidden className={`icon-tile is-sm d-none d-sm-grid ${tone}`}><Icon size={18} /></span>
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
              <ColumnChart label="Nombre de conversations par jour sur les 30 derniers jours" unit={["conversation", "conversations"]} every={5}
                items={home.daily.map((d) => ({ key: d.day, label: long(d.day), short: short(d.day), value: d.chats }))} />
            </div>
          </div>
        </div>
        <div className="col-xl-4 d-flex flex-column gap-4 min-w-0">
          <div className="card">
            <div className="card-header"><h2 className="h6 mb-0">À faire</h2></div>
            <ul className="list-group list-group-flush">
              {todo.map((t) => (
                <li key={t.href} className="list-group-item d-flex align-items-center gap-3 py-3">
                  <span aria-hidden className={`icon-tile is-sm ${t.count ? "is-red" : "is-green"}`}><t.icon size={17} /></span>
                  <div className="min-w-0 me-auto"><Link href={t.href} className="fw-semibold text-body stretched-link">{t.label}</Link><div className="small text-body-secondary">{t.count ? t.hint : "Rien en attente."}</div></div>
                  <span className={`badge rounded-pill ${t.count ? "text-bg-danger" : "bg-secondary-subtle text-secondary-emphasis"}`} data-testid={`todo-${t.href.split("/").pop()}`}>{t.count}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="card">
            <div className="card-header d-flex align-items-center gap-2"><h2 className="h6 mb-0 me-auto">Abonnement</h2><SubBadge status={home.sub.status} /></div>
            <div className="card-body d-flex gap-3 align-items-center">
              <span aria-hidden className="icon-tile is-sm"><CreditCard size={17} /></span>
              <div className="small">
                {home.sub.plan ? <><div className="fw-semibold">{home.sub.plan}</div><div className="text-body-secondary">{home.sub.status === "expired" ? "Terminé le" : "Jusqu'au"} {day(home.sub.endsOn)}</div></> : <div className="text-body-secondary">{STATUS.none.label}. Contactez Smart Assist pour choisir une formule.</div>}
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="card">
        <div className="card-header"><h2 className="h6 mb-0">Questions les plus posées, 30 derniers jours</h2></div>
        {home.top.length ? (
          <ol className="list-group list-group-flush list-group-numbered">
            {home.top.map((t) => <li key={t.q} className="list-group-item d-flex gap-3"><span className="me-auto">{t.q}</span><span className="small text-body-secondary text-nowrap">{t.n} fois</span></li>)}
          </ol>
        ) : <div className="card-body text-body-secondary">Pas encore de question. Partagez le lien du chat à vos clients.</div>}
      </div>
    </div>
  );
}
