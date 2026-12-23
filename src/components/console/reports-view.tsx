"use client";
import { Check, Copy, ExternalLink, FileBarChart, Mail, MessagesSquare, Send } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api";
import { date } from "@/lib/format";
import type { Frequency, ReportRow, ReportSettings } from "@/server/reports/service";

export type ReportItem = ReportRow & { period: string };
type Act = (what: string, fn: () => Promise<string | null>) => Promise<void>;
const KIND: Record<ReportRow["kind"], string> = { daily: "Quotidien", weekly: "Hebdomadaire", manual: "À la demande" };
const FREQ: [Frequency, string, string][] = [
  ["none", "Pas d'envoi automatique", "Vous générez les rapports vous-même."],
  ["daily", "Chaque jour", "Vers 8 h, le rapport de la veille."],
  ["weekly", "Chaque semaine", "Le lundi vers 8 h, le rapport de la semaine passée."],
];

const message = (name: string, r: ReportItem) => `Bonjour, voici le rapport de votre chat ${name}, ${r.period} : ${r.link}`;
const waUrl = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

/** Rapports d'activité envoyés à l'entreprise : réglage de l'envoi, rapport à la demande, historique. */
export function ReportsView({ slug, name, settings, reports, mail, busy, act }: { slug: string; name: string; settings: ReportSettings; reports: ReportItem[]; mail: boolean; busy: boolean; act: Act }) {
  const [form, setForm] = useState(settings);
  const [copied, setCopied] = useState<string | null>(null);
  const save = () => act("reports", async () => { await api("/api/plateforme", { type: "reports", slug, ...form }); return "Envoi des rapports enregistré."; });
  const now = (span: "today" | "week") => act("report-now", async () => { await api("/api/plateforme", { type: "report-now", slug, span }); return "Rapport prêt : envoyez-le par e-mail ou WhatsApp."; });
  const email = (r: ReportItem) => act("report-email", async () => { await api("/api/plateforme", { type: "report-email", slug, id: r.id }); return `Rapport envoyé à ${settings.email}.`; });
  const copy = (r: ReportItem) => void navigator.clipboard?.writeText(r.link).then(() => { setCopied(r.id); setTimeout(() => setCopied(null), 2000); }, () => {});

  return (
    <div className="row g-4">
      <div className="col-xl-5 d-flex flex-column gap-4">
        <form className="card" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <div className="card-header"><h2 className="h6 mb-0">Envoi automatique</h2></div>
          <div className="card-body d-flex flex-column gap-3">
            <fieldset>
              <legend className="form-label fw-semibold fs-6">Rythme</legend>
              {FREQ.map(([v, label, hint]) => (
                <div key={v} className="form-check mb-2">
                  <input className="form-check-input" type="radio" name="rythme" id={`rythme-${v}`} checked={form.frequency === v} onChange={() => setForm({ ...form, frequency: v })} />
                  <label className="form-check-label" htmlFor={`rythme-${v}`}><span className="fw-semibold">{label}</span><span className="d-block small text-body-secondary">{hint}</span></label>
                </div>
              ))}
            </fieldset>
            <div><label htmlFor="rapport-email" className="form-label fw-semibold">E-mail de l&apos;entreprise</label>
              <input id="rapport-email" type="email" maxLength={200} className="form-control" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="gerant@entreprise.ne" /></div>
            <div><label htmlFor="rapport-wa" className="form-label fw-semibold">Numéro WhatsApp</label>
              <input id="rapport-wa" type="tel" maxLength={30} className="form-control" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+227 90 00 00 00" />
              <div className="form-text">Avec l&apos;indicatif du pays. Le message s&apos;ouvre dans votre WhatsApp, prêt à envoyer.</div></div>
            {!mail && <div className="alert alert-warning py-2 mb-0 small">L&apos;envoi d&apos;e-mails n&apos;est pas encore configuré sur le serveur : les rapports attendent ici, et le bouton E-mail ouvre votre messagerie. Pour l&apos;envoi automatique, renseignez SMTP_HOST, SMTP_USER et SMTP_PASSWORD dans .env.local.</div>}
            <div><button className="btn btn-primary" disabled={busy}><Check aria-hidden size={18} />Enregistrer</button></div>
          </div>
        </form>
        <div className="card"><div className="card-body">
          <h2 className="h6">Générer maintenant</h2>
          <p className="small text-body-secondary">Un rapport sur l&apos;activité jusqu&apos;à cet instant.</p>
          <div className="d-flex flex-wrap gap-2">
            <button type="button" className="btn btn-white" disabled={busy} onClick={() => void now("today")}><FileBarChart aria-hidden size={17} />Aujourd&apos;hui</button>
            <button type="button" className="btn btn-white" disabled={busy} onClick={() => void now("week")}><FileBarChart aria-hidden size={17} />7 derniers jours</button>
          </div>
        </div></div>
      </div>

      <div className="col-xl-7">
        <div className="card">
          <div className="card-header"><h2 className="h6 mb-0">Rapports</h2></div>
          {reports.length ? (
            <ul className="list-group list-group-flush">
              {reports.map((r) => (
                <li key={r.id} className="list-group-item py-3" data-testid="report">
                  <div className="d-flex flex-wrap align-items-baseline gap-2">
                    <span className="fw-semibold me-auto">{KIND[r.kind]} · {r.period}</span>
                    <span className="small text-body-secondary">Créé le {date(r.createdAt)}</span>
                  </div>
                  <div className="d-flex flex-wrap gap-2 small mt-1">
                    {r.emailedAt && <span className="badge rounded-pill bg-success-subtle text-success-emphasis">E-mail envoyé</span>}
                    {r.whatsappAt && <span className="badge rounded-pill bg-success-subtle text-success-emphasis">WhatsApp ouvert</span>}
                    {r.emailError && !r.emailedAt && <span className="text-danger">{r.emailError}</span>}
                  </div>
                  <div className="d-flex flex-wrap gap-2 mt-2">
                    <a href={r.link} target="_blank" rel="noreferrer" className="btn btn-white btn-sm"><ExternalLink aria-hidden size={16} />Ouvrir</a>
                    <button type="button" className="btn btn-white btn-sm" onClick={() => copy(r)}>{copied === r.id ? <Check aria-hidden size={16} /> : <Copy aria-hidden size={16} />}{copied === r.id ? "Copié" : "Copier le lien"}</button>
                    {mail && settings.email
                      ? <button type="button" className="btn btn-white btn-sm" disabled={busy} onClick={() => void email(r)}><Send aria-hidden size={16} />E-mail</button>
                      : <a className="btn btn-white btn-sm" href={`mailto:${encodeURIComponent(settings.email)}?subject=${encodeURIComponent(`Rapport de votre chat ${name}`)}&body=${encodeURIComponent(message(name, r))}`}><Mail aria-hidden size={16} />E-mail</a>}
                    {settings.phone
                      ? <a className="btn btn-white btn-sm" href={waUrl(settings.phone, message(name, r))} target="_blank" rel="noreferrer"
                          onClick={() => void act("report-whatsapp", async () => { await api("/api/plateforme", { type: "report-whatsapp", slug, id: r.id }); return null; })}><MessagesSquare aria-hidden size={16} />WhatsApp</a>
                      : <span className="small text-body-secondary align-self-center">Ajoutez un numéro WhatsApp pour l&apos;envoyer.</span>}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="card-body text-center py-5">
              <span aria-hidden className="icon-tile mx-auto mb-3" style={{ width: "3.5rem", height: "3.5rem", borderRadius: "1rem" }}><FileBarChart size={26} /></span>
              <h3 className="h5">Aucun rapport pour l&apos;instant</h3>
              <p className="text-body-secondary mb-0">Choisissez un rythme d&apos;envoi, ou générez un rapport maintenant.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
