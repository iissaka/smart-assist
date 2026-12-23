"use client";
import { AlertTriangle, Banknote, CalendarClock, Check, CircleCheck, Plus, XCircle, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import type { BillingRow, Plan } from "@/server/billing/service";
import { day, money, SubBadge } from "./billing-labels";

export interface Overview { revenueMonth: number; active: number; ending: number; expired: number; rows: BillingRow[] }
type Draft = { id?: string; name: string; price: string; days: string; trial: boolean; active: boolean };
const draftOf = (p: Plan): Draft => ({ id: p.id, name: p.name, price: p.price === null ? "" : String(p.price), days: String(p.days), trial: p.trial, active: p.active });

function PlanRow({ plan, busy, onSave }: { plan: Draft; busy: boolean; onSave: (d: Draft) => void }) {
  const [d, setD] = useState(plan);
  const key = plan.id ?? "nouvelle";
  return (
    <form className="row g-2 align-items-end py-3 border-bottom" onSubmit={(e) => { e.preventDefault(); onSave(d); }}>
      <div className="col-md-3"><label htmlFor={`pn-${key}`} className="form-label small fw-semibold">Nom</label><input id={`pn-${key}`} required minLength={2} maxLength={40} className="form-control" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></div>
      <div className="col-6 col-md-2"><label htmlFor={`pp-${key}`} className="form-label small fw-semibold">Prix (F)</label><input id={`pp-${key}`} inputMode="numeric" pattern="[0-9 ]*" className="form-control" value={d.price} placeholder="À fixer" onChange={(e) => setD({ ...d, price: e.target.value })} /></div>
      <div className="col-6 col-md-2"><label htmlFor={`pd-${key}`} className="form-label small fw-semibold">Durée (jours)</label><input id={`pd-${key}`} type="number" min={1} max={3660} required className="form-control" value={d.days} onChange={(e) => setD({ ...d, days: e.target.value })} /></div>
      <div className="col-md-3 d-flex gap-3 pb-2">
        <div className="form-check"><input id={`pt-${key}`} type="checkbox" className="form-check-input" checked={d.trial} onChange={(e) => setD({ ...d, trial: e.target.checked })} /><label htmlFor={`pt-${key}`} className="form-check-label small">Essai</label></div>
        <div className="form-check form-switch"><input id={`pa-${key}`} type="checkbox" role="switch" className="form-check-input" checked={d.active} onChange={(e) => setD({ ...d, active: e.target.checked })} /><label htmlFor={`pa-${key}`} className="form-check-label small">Proposée</label></div>
      </div>
      <div className="col-md-2"><button className="btn btn-white w-100" disabled={busy}>{plan.id ? <Check aria-hidden size={17} /> : <Plus aria-hidden size={17} />}{plan.id ? "Enregistrer" : "Ajouter"}</button></div>
    </form>
  );
}

/** Abonnements de toutes les entreprises : revenus, échéances, formules. */
export function PlatformBilling({ overview, plans, busy, act }: { overview: Overview; plans: Plan[]; busy: boolean; act: (fn: () => Promise<string | null>) => Promise<void> }) {
  const [fresh, setFresh] = useState(0); // vide la ligne « nouvelle formule » après ajout
  const save = (d: Draft) => act(async () => {
    const price = d.price.replace(/\s/g, "");
    await api("/api/plateforme", { type: "plan", ...(d.id ? { id: d.id } : {}), name: d.name, price: price === "" ? null : Number(price), days: Number(d.days), trial: d.trial, active: d.active });
    if (!d.id) setFresh((n) => n + 1);
    return `Formule ${d.name} enregistrée.`;
  });
  const order = { expired: 0, ending: 1, none: 2, trial: 3, active: 4 } as const;
  const rows = [...overview.rows].sort((a, b) => order[a.status] - order[b.status]);
  const kpis: { label: string; value: string; sub: string; icon: LucideIcon; tone: string }[] = [
    { label: "Revenus du mois", value: money(overview.revenueMonth).replace("Gratuit", "0 F"), sub: "paiements notés ce mois-ci", icon: Banknote, tone: "is-green" },
    { label: "Abonnements actifs", value: String(overview.active), sub: "essais compris", icon: CircleCheck, tone: "is-blue" },
    { label: "À renouveler", value: String(overview.ending), sub: "fin dans 7 jours ou moins", icon: CalendarClock, tone: "is-amber" },
    { label: "Expirés", value: String(overview.expired), sub: "chat coupé 7 jours après la fin", icon: XCircle, tone: "is-red" },
  ];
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

      {overview.ending + overview.expired > 0 && (
        <div className="alert alert-warning d-flex gap-2 align-items-start mb-0"><AlertTriangle aria-hidden size={18} className="flex-shrink-0 mt-1" />
          <span>{overview.ending + overview.expired} entreprise{overview.ending + overview.expired > 1 ? "s" : ""} à relancer : ouvrez-la pour renouveler son abonnement.</span></div>
      )}

      <div className="card overflow-hidden">
        <div className="table-responsive">
          <table className="table align-middle mb-0">
            <thead className="table-light"><tr>
              <th scope="col" className="ps-3 ps-sm-4">Entreprise</th><th scope="col">Statut</th><th scope="col" className="d-none d-md-table-cell">Formule</th>
              <th scope="col" className="d-none d-md-table-cell">Fin</th><th scope="col" className="d-none d-lg-table-cell pe-4">Dernier paiement</th>
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.slug} data-testid="billing-row">
                  <td className="ps-3 ps-sm-4 py-3"><Link href={`/plateforme/${r.slug}?vue=abonnement`} className="fw-semibold text-body">{r.name}</Link></td>
                  <td><SubBadge status={r.status} /></td>
                  <td className="d-none d-md-table-cell">{r.plan ?? "—"}</td>
                  <td className="d-none d-md-table-cell text-body-secondary">{day(r.endsOn)}</td>
                  <td className="d-none d-lg-table-cell pe-4 text-body-secondary">{r.lastPayment ? `${money(r.lastPayment.amount)}, ${day(r.lastPayment.paidOn)}` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-header"><h2 className="h6 mb-0">Formules</h2></div>
        <div className="card-body pt-0">
          <p className="small text-body-secondary mt-3 mb-0">Le prix et la durée sont recopiés dans chaque abonnement : les modifier ne change pas les abonnements déjà pris.</p>
          {plans.map((p) => <PlanRow key={`${p.id}-${p.name}-${p.price}-${p.days}-${p.trial}-${p.active}`} plan={draftOf(p)} busy={busy} onSave={(d) => void save(d)} />)}
          <PlanRow key={`nouvelle-${fresh}`} plan={{ name: "", price: "", days: "30", trial: false, active: true }} busy={busy} onSave={(d) => void save(d)} />
        </div>
      </div>
    </div>
  );
}
