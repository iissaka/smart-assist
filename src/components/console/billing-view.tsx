"use client";
import { Banknote, CalendarCheck, Check } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api";
import type { PayMethod, Plan, SubStatus, Subscription, Payment } from "@/server/billing/service";
import { day, daysLeft, METHODS, money, SubBadge } from "./billing-labels";

export interface CompanyBilling { status: SubStatus; current: Subscription | null; subscriptions: Subscription[]; payments: Payment[] }
type Act = (what: string, fn: () => Promise<string | null>) => Promise<void>;

/** Abonnement d'une entreprise : en cours, renouvellement, paiements notés à la main. */
export function BillingView({ slug, name, billing, plans, today, busy, act }: { slug: string; name: string; billing: CompanyBilling; plans: Plan[]; today: string; busy: boolean; act: Act }) {
  const { status, current, subscriptions, payments } = billing;
  const offer = plans.filter((p) => p.active);
  const [planId, setPlanId] = useState(offer.find((p) => !p.trial)?.id ?? offer[0]?.id ?? "");
  const [startsOn, setStartsOn] = useState("");
  const [note, setNote] = useState("");
  const [pay, setPay] = useState<{ amount: string; method: PayMethod; reference: string; paidOn: string }>({ amount: "", method: "airtel_money", reference: "", paidOn: today });
  const left = current ? daysLeft(today, current.endsOn) : null;
  const chosen = offer.find((p) => p.id === planId);

  const subscribe = () => act("subscribe", async () => {
    await api("/api/plateforme", { type: "subscribe", slug, planId, ...(startsOn ? { startsOn } : {}), note });
    setStartsOn(""); setNote("");
    return `Abonnement ${chosen?.name ?? ""} enregistré pour ${name}.`;
  });
  const record = () => act("payment", async () => {
    await api("/api/plateforme", { type: "payment", slug, amount: Number(pay.amount.replace(/\s/g, "")), method: pay.method, reference: pay.reference, paidOn: pay.paidOn });
    setPay({ ...pay, amount: "", reference: "" });
    return "Paiement noté.";
  });

  return (
    <div className="row g-4">
      <div className="col-xl-7 d-flex flex-column gap-4">
        <div className="card"><div className="card-body">
          <div className="d-flex flex-wrap align-items-center gap-2 mb-2"><h2 className="h6 mb-0 me-auto">Abonnement en cours</h2><SubBadge status={status} /></div>
          {current ? (
            <>
              <div className="d-flex flex-wrap align-items-baseline gap-2"><span className="kpi">{current.planName}</span><span className="text-body-secondary">{money(current.price)}</span></div>
              <p className="mb-0 mt-1 text-body-secondary">Du {day(current.startsOn)} au {day(current.endsOn)}
                {left !== null && (left >= 0 ? ` · ${left === 0 ? "dernier jour" : `${left} jour${left > 1 ? "s" : ""} restant${left > 1 ? "s" : ""}`}` : ` · terminé depuis ${-left} jour${left < -1 ? "s" : ""}`)}</p>
              {status === "expired" && <div className="alert alert-danger mt-3 mb-0 py-2">Sans renouvellement, le chat est suspendu 7 jours après la fin. Il revient dès le nouvel abonnement.</div>}
              {status === "ending" && <div className="alert alert-warning mt-3 mb-0 py-2">L&apos;abonnement se termine bientôt : pensez à prévenir {name}.</div>}
            </>
          ) : <p className="mb-0 text-body-secondary">{name} n&apos;a pas encore d&apos;abonnement. Le chat reste en ligne : rien n&apos;est coupé sans abonnement enregistré.</p>}
        </div></div>

        <form className="card" onSubmit={(e) => { e.preventDefault(); void subscribe(); }}>
          <div className="card-header d-flex align-items-center gap-2"><CalendarCheck aria-hidden size={18} /><h2 className="h6 mb-0">{current ? "Renouveler ou changer de formule" : "Souscrire"}</h2></div>
          <div className="card-body row g-3">
            <div className="col-md-6">
              <label htmlFor="formule" className="form-label fw-semibold">Formule</label>
              <select id="formule" className="form-select" value={planId} onChange={(e) => setPlanId(e.target.value)} required>
                {offer.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.days} jours · {money(p.price)}</option>)}
              </select>
            </div>
            <div className="col-md-6">
              <label htmlFor="debut" className="form-label fw-semibold">Début <span className="fw-normal text-body-secondary">(facultatif)</span></label>
              <input id="debut" type="date" className="form-control" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
              <div className="form-text">Vide : {current && current.endsOn >= today ? `à la suite, le ${day(nextDay(current.endsOn))}` : "aujourd'hui"}.</div>
            </div>
            <div className="col-12"><label htmlFor="note-abo" className="form-label fw-semibold">Note <span className="fw-normal text-body-secondary">(facultatif)</span></label>
              <input id="note-abo" maxLength={500} className="form-control" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex. : offert le premier mois" /></div>
            <div className="col-12"><button className="btn btn-primary" disabled={busy || !planId}><Check aria-hidden size={18} />Enregistrer l&apos;abonnement</button></div>
          </div>
        </form>
      </div>

      <div className="col-xl-5 d-flex flex-column gap-4">
        <form className="card" onSubmit={(e) => { e.preventDefault(); void record(); }}>
          <div className="card-header d-flex align-items-center gap-2"><Banknote aria-hidden size={18} /><h2 className="h6 mb-0">Noter un paiement</h2></div>
          <div className="card-body row g-3">
            <p className="col-12 small text-body-secondary mb-0">Paiement reçu en dehors de l&apos;application. Rien n&apos;est encaissé ici.</p>
            <div className="col-sm-6"><label htmlFor="montant" className="form-label fw-semibold">Montant (F)</label>
              <input id="montant" inputMode="numeric" required pattern="[0-9 ]+" className="form-control" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} placeholder={chosen?.price ? String(chosen.price) : ""} /></div>
            <div className="col-sm-6"><label htmlFor="paye-le" className="form-label fw-semibold">Payé le</label>
              <input id="paye-le" type="date" required className="form-control" value={pay.paidOn} onChange={(e) => setPay({ ...pay, paidOn: e.target.value })} /></div>
            <div className="col-sm-6"><label htmlFor="moyen" className="form-label fw-semibold">Moyen</label>
              <select id="moyen" className="form-select" value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value as PayMethod })}>
                {Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></div>
            <div className="col-sm-6"><label htmlFor="reference" className="form-label fw-semibold">Référence</label>
              <input id="reference" maxLength={120} className="form-control" value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} placeholder="N° de transaction" /></div>
            <div className="col-12"><button className="btn btn-primary" disabled={busy}><Check aria-hidden size={18} />Noter le paiement</button></div>
          </div>
        </form>

        <div className="card">
          <div className="card-header"><h2 className="h6 mb-0">Historique</h2></div>
          {subscriptions.length || payments.length ? (
            <ul className="list-group list-group-flush">
              {payments.map((p) => (
                <li key={p.id} className="list-group-item d-flex gap-3 py-3" data-testid="payment">
                  <Banknote aria-hidden size={18} className="text-success flex-shrink-0 mt-1" />
                  <div className="me-auto"><div className="fw-semibold">{money(p.amount)} · {METHODS[p.method]}</div><div className="small text-body-secondary">{day(p.paidOn)}{p.reference ? ` · ${p.reference}` : ""}</div></div>
                </li>
              ))}
              {subscriptions.map((s) => (
                <li key={s.id} className="list-group-item d-flex gap-3 py-3">
                  <CalendarCheck aria-hidden size={18} className="text-body-secondary flex-shrink-0 mt-1" />
                  <div><div className="fw-semibold">{s.planName} · {money(s.price)}</div><div className="small text-body-secondary">Du {day(s.startsOn)} au {day(s.endsOn)}{s.note ? ` · ${s.note}` : ""}</div></div>
                </li>
              ))}
            </ul>
          ) : <div className="card-body text-body-secondary">Aucun abonnement ni paiement pour l&apos;instant.</div>}
        </div>
      </div>
    </div>
  );
}

const nextDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
