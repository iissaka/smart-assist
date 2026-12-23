"use client";
import "./console.scss";
import { BarChart3, Bell, Building2, Check, CreditCard, Home, ExternalLink, Inbox, LogOut, MessagesSquare, Pause, Play, Plus, Settings2, ShieldCheck, Store, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, messageOf } from "@/lib/api";
import { date } from "@/lib/format";
import type { Plan } from "@/server/billing/service";
import type { CompanyRequest, CompanyRow } from "@/server/companies/service";
import { SubBadge } from "./billing-labels";
import { PlatformBilling, type Overview } from "./platform-billing";
import { Robot } from "../art";
import { CompanyFace, titleOf } from "../company-mark";

type View = "entreprises" | "abonnements" | "demandes";
const HEAD: Record<View, [string, string]> = {
  entreprises: ["Entreprises", "Chaque entreprise reçoit son chat. Vous l'installez et le réglez ici."],
  abonnements: ["Abonnements", "Les formules prises par les entreprises, leurs échéances et les paiements notés."],
  demandes: ["Demandes", "Les entreprises qui ont demandé leur chat depuis la page d'accueil."],
};
const pct = (c: Pick<CompanyRow, "questions" | "missed">) => (c.questions ? `${Math.round(((c.questions - c.missed) / c.questions) * 100)} %` : "—");
const State = ({ active }: { active: boolean }) =>
  active ? <span className="badge rounded-pill text-bg-success bg-opacity-75">En ligne</span>
    : <span className="badge rounded-pill bg-secondary-subtle text-secondary-emphasis">Suspendu</span>;

/** Console de l'administration générale : toutes les entreprises, leur chat, et les demandes reçues. */
export function PlatformConsole({ companies, requests, user, airtel, start, billing, plans }: {
  companies: CompanyRow[]; requests: CompanyRequest[]; billing: Overview; plans: Plan[]; user: { name: string; email: string }; /** Accès aux agences Airtel */ airtel: boolean; start: View;
}) {
  const router = useRouter();
  const [view, setView] = useState<View>(start);
  const [creating, setCreating] = useState<{ name: string; contact: string; request?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const waiting = requests.filter((r) => r.status === "new");
  const subOf = new Map(billing.rows.map((r) => [r.slug, r.status]));
  const todo = waiting.length + billing.ending + billing.expired;
  const active = companies.filter((c) => c.active);
  const sum = (k: "chats" | "questions") => companies.reduce((n, c) => n + c[k], 0);

  useEffect(() => {
    if (!note?.ok) return;
    const t = setTimeout(() => setNote(null), 5000);
    return () => clearTimeout(t);
  }, [note]);

  const go = (v: View) => { setView(v); history.replaceState(null, "", v === "entreprises" ? "/plateforme" : `/plateforme?vue=${v}`); window.scrollTo({ top: 0 }); };
  const act = async (fn: () => Promise<string | null>) => {
    setBusy(true);
    setNote(null);
    try { const text = await fn(); if (text) setNote({ ok: true, text }); } catch (e) { setNote({ ok: false, text: messageOf(e) }); }
    router.refresh();
    setBusy(false);
  };
  const create = async () => {
    if (!creating) return;
    setBusy(true);
    try {
      const { slug } = await api<{ slug: string }>("/api/plateforme", { type: "create", ...creating });
      router.push(`/plateforme/${slug}?vue=fichiers`);
    } catch (e) { setNote({ ok: false, text: messageOf(e) }); setBusy(false); }
  };
  const newCompany = (from?: CompanyRequest) => { setCreating({ name: from?.company ?? "", contact: "", request: from?.id }); if (from) go("entreprises"); };
  const logout = async () => { await api("/api/auth/logout", {}); router.replace("/connexion"); router.refresh(); };

  const menu: { v: View; label: string; icon: LucideIcon; count: number; alert?: boolean }[] = [
    { v: "entreprises", label: "Entreprises", icon: Building2, count: companies.length },
    { v: "abonnements", label: "Abonnements", icon: CreditCard, count: billing.ending + billing.expired, alert: true },
    { v: "demandes", label: "Demandes", icon: Inbox, count: waiting.length, alert: true },
  ];
  const nav = (compact: boolean) => menu.map(({ v, label, icon: Icon, count, alert }) => (
    <li key={v} className="nav-item">
      <button type="button" onClick={() => go(v)} aria-current={view === v ? "page" : undefined} className={`nav-link w-100 text-start ${view === v ? "active" : ""} ${compact ? "py-2" : ""}`}>
        <Icon aria-hidden size={19} />{label}
        {count > 0 && <span className={`badge rounded-pill ms-auto ${alert ? "text-bg-danger" : "bg-secondary-subtle text-secondary-emphasis"}`}>{count}</span>}
      </button>
    </li>
  ));
  const desk = [
    { href: "/agent", label: "Visites et dossiers", icon: Store },
    { href: "/admin", label: "Agences Airtel", icon: Settings2 },
    { href: "/indicateurs", label: "Indicateurs", icon: BarChart3 },
  ];

  return (
    <div className="bs" lang="fr">
      <div className="console d-flex" data-bs-theme="light">
        <aside className="console-side d-none d-lg-flex flex-column px-3 py-3">
          <div className="side-brand">
            <span aria-hidden className="icon-tile" style={{ width: "2.5rem", height: "2.5rem", borderRadius: "50%" }}><Robot className="size-7" /></span>
            <div className="min-w-0 lh-sm"><div className="fw-bold">Smart Assist</div><div className="small text-body-secondary">Administration générale</div></div>
          </div>
          <div className="side-caption">Plateforme</div>
          <nav aria-label="Administration générale"><ul className="nav nav-pills flex-column gap-1">{nav(false)}</ul></nav>
          {airtel && (
            <>
              <div className="side-caption">Airtel</div>
              <ul className="nav nav-pills flex-column gap-1">{desk.map(({ href, label, icon: Icon }) => <li key={href} className="nav-item"><Link href={href} className="nav-link"><Icon aria-hidden size={19} />{label}</Link></li>)}</ul>
            </>
          )}
          <p className="mt-auto mb-0 px-2 pt-4 small text-body-secondary">Smart Assist · un chat pour chaque entreprise</p>
        </aside>

        <div className="console-main flex-grow-1">
          <header className="console-top d-none d-lg-flex align-items-center gap-3">
            <nav aria-label="Fil d'Ariane" className="me-auto"><ol className="breadcrumb mb-0 align-items-center">
              <li className="breadcrumb-item d-flex align-items-center gap-2"><Home aria-hidden size={16} />Administration générale</li>
              <li className="breadcrumb-item active" aria-current="page">{HEAD[view][0]}</li>
            </ol></nav>
            <button type="button" className="btn btn-link position-relative text-body-secondary p-2" onClick={() => go(waiting.length ? "demandes" : "abonnements")}
              aria-label={`À traiter : ${todo}`} title="À traiter"><Bell aria-hidden size={20} />{todo > 0 && <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill text-bg-danger">{todo}</span>}</button>
            <div className="d-flex align-items-center gap-2 ps-3 border-start">
              <span aria-hidden className="avatar">{user.name.trim().charAt(0).toUpperCase() || "?"}</span>
              <div className="lh-sm"><div className="fw-semibold">{user.name}</div><div className="small text-body-secondary">{user.email}</div></div>
              <button type="button" onClick={() => void logout()} className="btn btn-link text-body-secondary p-2" aria-label="Se déconnecter" title="Se déconnecter"><LogOut aria-hidden size={18} /></button>
            </div>
          </header>
          <header className="d-lg-none sticky-top bg-white border-bottom">
            <div className="d-flex align-items-center gap-2 px-3 pt-2">
              <span aria-hidden className="icon-tile is-sm" style={{ borderRadius: "50%" }}><Robot className="size-6" /></span>
              <span className="fw-bold me-auto">Smart Assist</span>
              <button type="button" onClick={() => void logout()} className="btn btn-white btn-sm" aria-label="Se déconnecter"><LogOut aria-hidden size={16} /></button>
            </div>
            <nav aria-label="Administration générale" className="console-tabs overflow-auto px-2 py-2"><ul className="nav nav-pills flex-nowrap gap-1">
              {nav(true)}
              {airtel && desk.map(({ href, label, icon: Icon }) => <li key={href} className="nav-item"><Link href={href} className="nav-link py-2"><Icon aria-hidden size={19} />{label}</Link></li>)}
            </ul></nav>
          </header>

          <main id="contenu" className="console-body px-3 px-md-4 px-xl-5 py-4 py-lg-5">
            <div className="d-flex flex-wrap align-items-end gap-3 mb-4">
              <div className="me-auto">
                <h1 className="h3 mb-1">{HEAD[view][0]}</h1>
                <p className="text-body-secondary mb-0">{HEAD[view][1]}</p>
              </div>
              {view === "entreprises" && !creating && <button type="button" className="btn btn-primary" onClick={() => newCompany()}><Plus aria-hidden size={18} />Nouvelle entreprise</button>}
            </div>

            {view === "entreprises" && (
              <div className="d-flex flex-column gap-4">
                {creating && (
                  <form className="card" onSubmit={(e) => { e.preventDefault(); void create(); }}>
                    <div className="card-header d-flex align-items-center"><h2 className="h6 mb-0 me-auto">Nouvelle entreprise</h2><button type="button" className="btn-close" aria-label="Fermer" onClick={() => setCreating(null)} /></div>
                    <div className="card-body row g-3">
                      <div className="col-md-6"><label htmlFor="nom" className="form-label fw-semibold">Nom de l&apos;entreprise</label><input id="nom" autoFocus required minLength={2} maxLength={60} className="form-control" value={creating.name} onChange={(e) => setCreating({ ...creating, name: e.target.value })} /></div>
                      <div className="col-md-6"><label htmlFor="contact" className="form-label fw-semibold">Contact donné aux clients <span className="fw-normal text-body-secondary">(facultatif)</span></label><input id="contact" maxLength={200} className="form-control" placeholder="Téléphone, WhatsApp ou adresse" value={creating.contact} onChange={(e) => setCreating({ ...creating, contact: e.target.value })} /></div>
                      <div className="col-12 d-flex flex-wrap align-items-center gap-3">
                        <button className="btn btn-primary" disabled={busy}>{busy ? <span className="spinner-border spinner-border-sm" aria-hidden /> : <Check aria-hidden size={18} />}Créer le chat</button>
                        <span className="small text-body-secondary">Ensuite : déposer ses documents, son logo, puis lui remettre le lien.</span>
                      </div>
                    </div>
                  </form>
                )}
                <div className="row g-3">
                  {[
                    { label: "Entreprises actives", value: active.length, sub: `${companies.length - active.length} suspendue${companies.length - active.length > 1 ? "s" : ""}`, icon: Building2, tone: "is-blue" },
                    { label: "Conversations", value: sum("chats"), sub: "30 derniers jours", icon: MessagesSquare, tone: "is-green" },
                    { label: "Questions posées", value: sum("questions"), sub: "30 derniers jours", icon: ShieldCheck, tone: "is-violet" },
                    { label: "Demandes à traiter", value: waiting.length, sub: waiting.length ? "à rappeler" : "aucune en attente", icon: Inbox, tone: "is-amber" },
                  ].map(({ label, value, sub, icon: Icon, tone }) => (
                    <div key={label} className="col-6 col-xl-3">
                      <div className="card h-100"><div className="card-body d-flex gap-3 align-items-start">
                        <span aria-hidden className={`icon-tile d-none d-sm-grid ${tone}`}><Icon size={20} /></span>
                        <div className="min-w-0"><div className="small text-body-secondary">{label}</div><div className="kpi mt-1">{value.toLocaleString("fr-FR")}</div><div className="small text-body-secondary mt-1">{sub}</div></div>
                      </div></div>
                    </div>
                  ))}
                </div>
                <div className="card overflow-hidden">
                  <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0">
                      <thead className="table-light"><tr>
                        <th scope="col" className="ps-3 ps-sm-4">Entreprise</th><th scope="col" className="d-none d-sm-table-cell">État</th><th scope="col" className="d-none d-md-table-cell">Fichiers</th>
                        <th scope="col" className="d-none d-md-table-cell">Conversations</th><th scope="col" className="d-none d-xl-table-cell">Réponses trouvées</th><th scope="col" className="d-none d-lg-table-cell">Abonnement</th><th scope="col" className="d-none d-xl-table-cell">Créée le</th>
                        <th scope="col" className="pe-3 pe-sm-4 text-end"><span className="visually-hidden">Actions</span></th>
                      </tr></thead>
                      <tbody>
                        {companies.map((c) => (
                          <tr key={c.id} data-testid="company">
                            <td className="ps-3 ps-sm-4 py-3"><div className="d-flex align-items-center gap-3">
                              <CompanyFace company={{ logo: c.hasLogo ? `/c/${c.slug}/logo?v=${c.revision}` : null }} className="size-9" />
                              <div className="min-w-0"><Link href={`/plateforme/${c.slug}`} className="fw-semibold text-body">{titleOf(c)}</Link><div className="small text-body-secondary">/c/{c.slug}</div><div className="d-sm-none mt-1"><State active={c.active} /></div></div>
                            </div></td>
                            <td className="d-none d-sm-table-cell"><State active={c.active} /></td>
                            <td className="d-none d-md-table-cell">{c.files ? `${c.files} (${c.passages} rép.)` : <span className="text-body-secondary">aucun</span>}</td>
                            <td className="d-none d-md-table-cell">{c.chats.toLocaleString("fr-FR")}</td>
                            <td className="d-none d-xl-table-cell">{pct(c)}{c.missed > 0 && <span className="badge rounded-pill text-bg-danger ms-2" title="Questions sans réponse">{c.missed}</span>}</td>
                            <td className="d-none d-lg-table-cell"><SubBadge status={subOf.get(c.slug) ?? "none"} /></td>
                            <td className="d-none d-xl-table-cell text-body-secondary">{date(c.createdAt)}</td>
                            <td className="pe-3 pe-sm-4 text-end text-nowrap">
                              <span className="d-inline-flex gap-2">
                                <Link href={`/plateforme/${c.slug}`} className="btn btn-white btn-sm" aria-label={`Régler ${c.name}`}><Settings2 aria-hidden size={16} /><span className="d-none d-sm-inline">Régler</span></Link>
                                {c.active && <a href={`/c/${c.slug}`} target="_blank" rel="noreferrer" className="btn btn-white btn-sm" aria-label={`Ouvrir le chat de ${c.name}`}><ExternalLink aria-hidden size={16} /></a>}
                                {c.engine === "standard" && <button type="button" disabled={busy} className="btn btn-white btn-sm" aria-label={`${c.active ? "Suspendre" : "Réactiver"} ${c.name}`} title={c.active ? "Suspendre" : "Réactiver"}
                                  onClick={() => void act(async () => { await api("/api/plateforme", { type: "active", slug: c.slug, active: !c.active }); return c.active ? `Le chat de ${c.name} est suspendu.` : `Le chat de ${c.name} est de nouveau en ligne.`; })}>
                                  {c.active ? <Pause aria-hidden size={16} /> : <Play aria-hidden size={16} />}
                                </button>}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {view === "abonnements" && <PlatformBilling overview={billing} plans={plans} busy={busy} act={act} />}
            {view === "demandes" && (requests.length ? (
              <div className="d-flex flex-column gap-3" style={{ maxWidth: 860 }}>
                {requests.map((r) => (
                  <div key={r.id} data-testid="request" className={`card ${r.status === "done" ? "opacity-75" : ""}`}><div className="card-body">
                    <div className="d-flex flex-wrap gap-2 align-items-start">
                      <div className="me-auto min-w-0">
                        <div className="fw-bold fs-6">{r.company}</div>
                        <div className="text-body-secondary">{r.fullName} · <span className="text-body">{r.contact}</span></div>
                      </div>
                      <span className="small text-body-secondary">{date(r.createdAt)}</span>
                    </div>
                    {r.message && <p className="mt-2 mb-0" style={{ whiteSpace: "pre-line" }}>{r.message}</p>}
                    <div className="d-flex flex-wrap gap-2 mt-3">
                      {r.status === "new" ? (
                        <>
                          <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => newCompany(r)}><Plus aria-hidden size={16} />Créer ce chat</button>
                          <button type="button" className="btn btn-white btn-sm" disabled={busy} onClick={() => void act(async () => { await api("/api/plateforme", { type: "close", id: r.id }); return "Demande classée."; })}>Classer</button>
                        </>
                      ) : r.slug ? <Link href={`/plateforme/${r.slug}`} className="btn btn-white btn-sm"><Check aria-hidden size={16} />Chat créé : régler</Link> : <span className="badge bg-secondary-subtle text-secondary-emphasis">Classée</span>}
                    </div>
                  </div></div>
                ))}
              </div>
            ) : (
              <div className="card"><div className="card-body text-center py-5">
                <span aria-hidden className="icon-tile mx-auto mb-3" style={{ width: "3.5rem", height: "3.5rem", borderRadius: "1rem" }}><Inbox size={26} /></span>
                <h2 className="h5">Aucune demande pour l&apos;instant</h2>
                <p className="text-body-secondary mb-0">Elles arrivent ici quand une entreprise remplit le formulaire « Demander mon chat » de la page d&apos;accueil.</p>
              </div></div>
            ))}
          </main>
        </div>

        {note && (
          <div className="toast-container toast-zone position-fixed bottom-0 end-0 p-3">
            <div role={note.ok ? "status" : "alert"} className={`toast show align-items-center border-0 ${note.ok ? "text-bg-success" : "text-bg-danger"}`}>
              <div className="d-flex">
                <div className="toast-body fs-6">{note.text}</div>
                <button type="button" className="btn-close btn-close-white me-2 m-auto" aria-label="Fermer" onClick={() => setNote(null)} />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
