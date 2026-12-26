"use client";
import "./console.scss";
import {
  AlertTriangle, ArrowLeft, Building2, Check, CheckCircle2, Copy, Download, ExternalLink, FileSpreadsheet, FileText, FileType2, FileUp, ImagePlus, LayoutDashboard, LogOut, MessageCircleQuestion,
  CreditCard, FileBarChart, KeyRound, MessagesSquare, Palette, Plug, QrCode, Share2, Trash2, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import { api, ApiError, messageOf } from "@/lib/api";
import { date } from "@/lib/format";
import type { Plan } from "@/server/billing/service";
import type { ChannelView } from "@/server/channels/service";
import type { Dashboard } from "@/server/companies/service";
import type { ReportSettings } from "@/server/reports/service";
import { SubBadge } from "./billing-labels";
import { BillingView, type CompanyBilling } from "./billing-view";
import { IntegrateView } from "./integrate-view";
import { ReportsView, type ReportItem } from "./reports-view";
import type { TeamMember } from "@/server/space/team";
import { TeamView } from "../space/team-view";
import { CompanyFace, titleOf } from "../company-mark";

import { InstallBar } from "./install-bar";
import { INSTALL, installDone } from "./install-steps";
import { VIEWS, type View } from "./views";
import { QR_LIEN } from "@/lib/features";
const MENU: Record<View, { label: string; icon: LucideIcon; title: string; lead: string }> = {
  accueil: { label: "Vue d'ensemble", icon: LayoutDashboard, title: "Vue d'ensemble", lead: "Le chat en un coup d'œil, sur les 30 derniers jours." },
  fichiers: { label: "Fichiers", icon: FileText, title: "Fichiers", lead: "Le chat répond avec ce que contiennent ces fichiers." },
  questions: { label: "Questions", icon: MessageCircleQuestion, title: "Questions sans réponse", lead: "Les questions des clients restées sans réponse. Répondez une fois : le chat s'en souviendra." },
  apparence: { label: "Apparence", icon: Palette, title: "Apparence", lead: "Le nom, le logo et la couleur de l'entreprise, partout dans le chat." },
  partager: { label: "Partager", icon: Share2, title: "Partager", lead: QR_LIEN ? "Le lien et le QR code à remettre à l'entreprise. Ses clients n'ont rien à installer." : "Le lien à remettre à l'entreprise. Ses clients n'ont rien à installer." },
  integrer: { label: "Intégrer", icon: Plug, title: "Intégrer le chat", lead: "Le même chat sur le site web de l'entreprise, sur Telegram et sur WhatsApp." },
  rapports: { label: "Rapports", icon: FileBarChart, title: "Rapports", lead: "L'activité du chat, envoyée à l'entreprise chaque jour ou chaque semaine." },
  acces: { label: "Accès à l'espace", icon: KeyRound, title: "Accès à l'espace de l'entreprise", lead: "Les comptes de l'entreprise sur son espace : tableau de bord, conversations, questions, rappels et rapports. Créez d'abord le gérant." },
  abonnement: { label: "Abonnement", icon: CreditCard, title: "Abonnement", lead: "La formule prise par l'entreprise et ses paiements." },
};
/** Menu en trois parties : le chat, sa diffusion, la gestion de l'entreprise. */
const GROUPS: [string, View[]][] = [["Chat", ["accueil", "fichiers", "questions", "apparence"]], ["Diffusion", ["partager", "integrer", "rapports"]], ["Gestion", ["acces", "abonnement"]]];
const COLORS = ["#e10512", "#c2410c", "#a16207", "#15803d", "#0f766e", "#1d4ed8", "#6d28d9", "#be185d", "#1f2937"];
/** Modèle à remplir, lisible par Excel (point-virgule et marque d'encodage). */
const TEMPLATE = `data:text/csv;charset=utf-8,${encodeURIComponent("\ufeffQuestion;Réponse\r\nQuels sont vos horaires ?;Du lundi au samedi, de 8h à 18h.\r\nOù êtes-vous situés ?;Écrivez ici votre adresse.\r\nQuels sont vos prix ?;Écrivez ici vos prix.\r\n")}`;
const plural = (n: number, word: string) => `${n.toLocaleString("fr-FR")} ${word}${n > 1 ? "s" : ""}`;

async function sendFile(path: string, file: Blob | null, name = "logo.png") {
  const form = new FormData();
  if (file) form.append("fichier", file, name);
  const res = await fetch(path, { method: "POST", body: form }).catch(() => null);
  if (!res) throw new ApiError("offline", "Connexion impossible. Vérifiez votre réseau, puis réessayez.", 0);
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError("upload", json?.error?.message ?? "Le fichier n'a pas pu être envoyé. Réessayez.", res.status);
  return json as { name: string; passages: number; skipped: number };
}

/** Réduit le logo et y lit la couleur dominante, pour que le chat prenne les couleurs de l'entreprise tout seul. */
async function readLogo(file: File): Promise<{ png: Blob; color: string | null }> {
  const image = await createImageBitmap(file), scale = Math.min(1, 256 / Math.max(image.width, image.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(image.width * scale)), height: Math.max(1, Math.round(image.height * scale)) });
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height), bins = new Map<number, number[]>();
  for (let i = 0; i < data.length; i += 16) {
    const [r, g, b, a] = [data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!], vivid = Math.max(r, g, b) - Math.min(r, g, b);
    if (a < 200 || vivid < 50) continue; // transparent, blanc, gris ou noir : pas une couleur de marque
    const key = ((r >> 5) << 10) | ((g >> 5) << 5) | (b >> 5), s = bins.get(key) ?? [0, 0, 0, 0];
    bins.set(key, [s[0]! + r * vivid, s[1]! + g * vivid, s[2]! + b * vivid, s[3]! + vivid]);
  }
  const top = [...bins.values()].sort((a, b) => b[3]! - a[3]!)[0];
  const png = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("image"))), "image/png"));
  return { png, color: top ? `#${top.slice(0, 3).map((v) => Math.round(v / top[3]!).toString(16).padStart(2, "0")).join("")}` : null };
}

const iconOf = (name: string): LucideIcon => (/\.(xlsx|csv)$/i.test(name) ? FileSpreadsheet : /\.docx$/i.test(name) ? FileType2 : /\.[a-z]+$/i.test(name) ? FileText : MessagesSquare);
const kindOf = (name: string) => name.match(/\.([a-z]+)$/i)?.[1]?.toUpperCase() ?? "Réponses";

/** Le réglage du chat d'une entreprise par l'administration générale : fichiers, questions, apparence et lien, dans une console Bootstrap. */
export interface Business {
  base: string; today: string; billing: CompanyBilling; plans: Plan[]; channels: ChannelView[];
  reports: { settings: ReportSettings; reports: ReportItem[]; mail: boolean };
  team: TeamMember[];
}
export function CompanyConsole({ data, link, qr, user, start, business, install = false }: { data: Dashboard; link: string; qr: string; user: { name: string; email: string }; start: View; business: Business; /** Installation guidée */ install?: boolean }) {
  const router = useRouter();
  const { company, files, stats, missing } = data;
  const [view, setView] = useState<View>(start);
  const [busy, setBusy] = useState<string | null>(null);
  const [installing, setInstalling] = useState(install);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  /** Change à chaque réglage : l'aperçu se recharge et montre le vrai chat. */
  const [turn, setTurn] = useState(0);
  const picker = useRef<HTMLInputElement>(null);
  const logo = company.hasLogo ? `/c/${company.slug}/logo?v=${company.revision}` : null;
  const known = files.reduce((n, f) => n + f.passages, 0);
  const base = `/plateforme/${company.slug}`, q = `?c=${company.slug}`;
  const tabs = useRef<HTMLElement>(null);
  // Sur téléphone, l'onglet ouvert reste visible dans la barre qui défile.
  useEffect(() => { tabs.current?.querySelector(".active")?.scrollIntoView({ block: "nearest", inline: "center" }); }, [view]);

  useEffect(() => {
    if (!note?.ok) return;
    const t = setTimeout(() => setNote(null), 5000);
    return () => clearTimeout(t);
  }, [note]);

  const standard = company.engine === "standard";
  const done = installDone({ files: files.length, hasLogo: company.hasLogo, contact: company.contact, owners: business.team.filter((m) => m.role === "owner" && m.active).length, hasSubscription: business.billing.subscriptions.length > 0, chats: stats.chats });
  const open = (v: View, guided: boolean) => {
    setView(v);
    history.replaceState(null, "", guided ? `${base}?installer=1&vue=${v}` : v === "accueil" ? base : `${base}?vue=${v}`);
    window.scrollTo({ top: 0 });
  };
  const go = (v: View) => open(v, installing);
  /** Ouvre le parcours à la première étape non faite. */
  const startInstall = () => { setInstalling(true); open(INSTALL[Math.max(0, done.indexOf(false))]!.view, true); };
  const finish = () => { setInstalling(false); open("accueil", false); };
  const act = async (what: string, fn: () => Promise<string | null>) => {
    setBusy(what);
    setNote(null);
    try { const text = await fn(); if (text) setNote({ ok: true, text }); } catch (e) { setNote({ ok: false, text: messageOf(e) }); }
    router.refresh();
    setTurn((n) => n + 1);
    setBusy(null);
  };
  const deposit = (list: FileList | null) => {
    const chosen = [...(list ?? [])];
    if (!chosen.length || busy) return;
    void act("file", async () => {
      let found = 0, skipped = 0;
      for (const f of chosen) { const r = await sendFile(`/api/entreprise/fichiers${q}`, f, f.name); found += r.passages; skipped += r.skipped; }
      return `C'est en ligne : le chat connaît ${found} réponse${found > 1 ? "s" : ""} de plus.${skipped ? ` ${skipped} passage${skipped > 1 ? "s" : ""} suspect${skipped > 1 ? "s" : ""} écarté${skipped > 1 ? "s" : ""}.` : ""}`;
    });
  };
  const logout = async () => { await api("/api/auth/logout", {}); router.replace("/connexion"); router.refresh(); };
  const shared = { company, logo, busy: !!busy, act, turn, q };
  const dropzone = (big: boolean) => <Dropzone big={big} busy={busy === "file"} disabled={!!busy} onPick={() => picker.current?.click()} onDrop={deposit} />;

  const nav = (v: View, compact = false) => {
    const { label, icon: Icon } = MENU[v], count = v === "fichiers" ? files.length : v === "questions" ? missing.length : 0;
    return (
      <li key={v} className="nav-item">
        <button type="button" onClick={() => go(v)} aria-current={view === v ? "page" : undefined} className={`nav-link w-100 text-start ${view === v ? "active" : ""} ${compact ? "py-2" : ""}`}>
          <Icon aria-hidden size={19} strokeWidth={2} />{label}
          {count > 0 && <span className={`badge rounded-pill ms-auto ${v === "questions" ? "text-bg-danger" : "bg-secondary-subtle text-secondary-emphasis"}`}>{count}</span>}
        </button>
      </li>
    );
  };

  return (
    <div className="bs" lang="fr">
      <div className="console d-flex" data-bs-theme="light">
        <input ref={picker} type="file" multiple accept=".pdf,.docx,.xlsx,.csv,.txt,.md" className="visually-hidden" aria-label="Choisir un fichier" onChange={(e) => { deposit(e.target.files); e.target.value = ""; }} />

        <aside className="console-side d-none d-lg-flex flex-column px-3 py-3">
          <div className="side-brand">
            <CompanyFace company={{ logo }} className="size-10" />
            <div className="min-w-0 lh-sm"><div className="fw-bold text-truncate">{titleOf(company)}</div><div className="small text-body-secondary">Réglage du chat</div></div>
          </div>
          <Link href="/plateforme" className="d-flex align-items-center gap-2 small fw-semibold px-2"><ArrowLeft aria-hidden size={16} />Toutes les entreprises</Link>
          <nav aria-label="Administration"><ul className="nav nav-pills flex-column gap-1">
            {GROUPS.map(([caption, views]) => <Fragment key={caption}><li className="side-caption">{caption}</li>{views.map((v) => nav(v))}</Fragment>)}
          </ul></nav>
          <div className="mt-auto pt-4">
            <a href={`/c/${company.slug}`} target="_blank" rel="noreferrer" className="btn btn-white w-100"><ExternalLink aria-hidden size={17} />Voir le chat</a>
          </div>
        </aside>

        <div className="console-main flex-grow-1">
          <header className="console-top d-none d-lg-flex align-items-center gap-3">
            <nav aria-label="Fil d'Ariane" className="me-auto min-w-0"><ol className="breadcrumb mb-0 align-items-center flex-nowrap">
              <li className="breadcrumb-item"><Link href="/plateforme" className="d-flex align-items-center gap-2"><Building2 aria-hidden size={16} />Entreprises</Link></li>
              <li className="breadcrumb-item text-truncate">{company.name}</li>
              <li className="breadcrumb-item active" aria-current="page">{MENU[view].label}</li>
            </ol></nav>
            <SubBadge status={business.billing.status} />
            <div className="d-flex align-items-center gap-2 ps-3 border-start">
              <span aria-hidden className="avatar">{user.name.trim().charAt(0).toUpperCase() || "?"}</span>
              <div className="lh-sm"><div className="fw-semibold">{user.name}</div><div className="small text-body-secondary">{user.email}</div></div>
              <button type="button" onClick={() => void logout()} className="btn btn-link text-body-secondary p-2" aria-label="Se déconnecter" title="Se déconnecter"><LogOut aria-hidden size={18} /></button>
            </div>
          </header>
          <header className="d-lg-none sticky-top bg-white border-bottom">
            <div className="d-flex align-items-center gap-2 px-3 pt-2">
              <Link href="/plateforme" className="btn btn-white btn-sm" aria-label="Toutes les entreprises"><ArrowLeft aria-hidden size={16} /></Link>
              <CompanyFace company={{ logo }} className="size-9" />
              <span className="fw-bold text-truncate me-auto">{titleOf(company)}</span>
              <a href={`/c/${company.slug}`} target="_blank" rel="noreferrer" className="btn btn-white btn-sm" aria-label="Voir le chat"><ExternalLink aria-hidden size={16} /></a>
              <button type="button" onClick={() => void logout()} className="btn btn-white btn-sm" aria-label="Se déconnecter"><LogOut aria-hidden size={16} /></button>
            </div>
            <nav ref={tabs} aria-label="Administration" className="console-tabs overflow-auto px-2 py-2"><ul className="nav nav-pills flex-nowrap gap-1">
              {VIEWS.map((v) => nav(v, true))}
            </ul></nav>
          </header>

          <main id="contenu" className="console-body px-3 px-md-4 px-xl-5 py-4 py-lg-5">
            <div className="d-flex flex-wrap align-items-end gap-3 mb-4">
              <div className="me-auto">
                <h1 className="h3 mb-1">{view === "accueil" && !files.length ? `Installer le chat de ${company.name}` : MENU[view].title}</h1>
                <p className="text-body-secondary mb-0">{view === "accueil" && !files.length ? "Déposez les documents de l'entreprise, ajoutez son logo, puis remettez-lui le lien." : MENU[view].lead}</p>
              </div>
              {view === "fichiers" && files.length > 0 && <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => picker.current?.click()}><FileUp aria-hidden size={18} />Ajouter un fichier</button>}
              {view === "accueil" && files.length > 0 && <button type="button" className="btn btn-primary" onClick={() => go("partager")}><Share2 aria-hidden size={18} />Remettre le lien</button>}
            </div>

            {installing && standard && <InstallBar view={view} done={done} go={go} finish={finish} />}
            {view === "accueil" && <Overview data={data} known={known} dropzone={dropzone} go={go} done={done} standard={standard} startInstall={startInstall} {...shared} />}
            {view === "fichiers" && <Files files={files} dropzone={dropzone} {...shared} />}
            {view === "questions" && <Questions missing={missing} stats={stats} go={go} {...shared} />}
            {view === "apparence" && <Look {...shared} />}
            {view === "partager" && <Share link={link} qr={qr} name={company.name} slug={company.slug} />}
            {view === "integrer" && <IntegrateView slug={company.slug} name={company.name} base={business.base} standard={company.engine === "standard"} channels={business.channels} busy={!!busy} act={act} />}
            {view === "rapports" && <ReportsView slug={company.slug} name={company.name} {...business.reports} busy={!!busy} act={act} />}
            {view === "acces" && (company.engine === "standard" ? <TeamView team={business.team} me={null} slug={company.slug} loginUrl={`${business.base}/connexion`} /> : <div className="alert alert-info">Airtel a son propre espace : ses comptes se gèrent dans Administration → Paramètres → Utilisateurs.</div>)}
            {view === "abonnement" && <BillingView slug={company.slug} name={company.name} billing={business.billing} plans={business.plans} today={business.today} busy={!!busy} act={act} />}
          </main>
        </div>

        {note && (
          <div className="toast-container toast-zone position-fixed bottom-0 end-0 p-3">
            <div role={note.ok ? "status" : "alert"} className={`toast show align-items-center border-0 ${note.ok ? "text-bg-success" : "text-bg-danger"}`}>
              <div className="d-flex">
                <div className="toast-body d-flex gap-2 align-items-start fs-6">{note.ok ? <CheckCircle2 aria-hidden size={18} className="flex-shrink-0 mt-1" /> : <AlertTriangle aria-hidden size={18} className="flex-shrink-0 mt-1" />}<span>{note.text}</span></div>
                <button type="button" className="btn-close btn-close-white me-2 m-auto" aria-label="Fermer" onClick={() => setNote(null)} />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

type Shared = { company: Dashboard["company"]; logo: string | null; busy: boolean; act: (what: string, fn: () => Promise<string | null>) => Promise<void>; turn: number; /** ?c=slug : l'entreprise réglée */ q: string };

function Dropzone({ big, busy, disabled, onPick, onDrop }: { big: boolean; busy: boolean; disabled: boolean; onPick: () => void; onDrop: (f: FileList) => void }) {
  const [over, setOver] = useState(false);
  return (
    <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); onDrop(e.dataTransfer.files); }}
      className={`dropzone text-center px-4 ${big ? "py-5" : "py-4"} ${over ? "is-over" : ""}`}>
      {busy ? (
        <p role="status" className="d-flex align-items-center justify-content-center gap-3 fs-5 fw-semibold mb-0 py-3"><span className="spinner-border text-primary" aria-hidden />Lecture du fichier…</p>
      ) : (
        <>
          {big && <span aria-hidden className="icon-tile mx-auto mb-3" style={{ width: "3.5rem", height: "3.5rem", borderRadius: "1rem" }}><FileUp size={26} /></span>}
          {big && <h2 className="h5 mb-1">Déposez les documents de l&apos;entreprise</h2>}
          {big && <p className="text-body-secondary mb-3">Horaires, prix, services, questions fréquentes : le chat répondra avec ce qu&apos;ils contiennent.</p>}
          <button type="button" disabled={disabled} onClick={onPick} className={`btn btn-primary ${big ? "btn-lg px-4" : ""}`}><FileUp aria-hidden size={18} />{big ? "Choisir un fichier" : "Ajouter un fichier"}</button>
          <p className="small text-body-secondary mt-3 mb-0">PDF, Word, Excel, CSV ou texte, 10 Mo au maximum. Vous pouvez aussi le glisser ici.</p>
          {big && <p className="small mt-1 mb-0"><a href={TEMPLATE} download="mes-questions.csv" className="fw-semibold link-underline link-underline-opacity-25">Télécharger un modèle à remplir</a></p>}
        </>
      )}
    </div>
  );
}

function Phone({ slug, turn }: { slug: string; turn: number }) {
  return <div className="phone"><iframe key={turn} src={`/c/${slug}?apercu=1`} title="Aperçu du chat" /></div>;
}

const HINTS: Record<string, [string, string]> = {
  fichiers: ["Le chat répond avec son contenu.", "Déposer"],
  apparence: ["Le chat prend la couleur du logo ; le contact est donné quand il n'a pas la réponse.", "Ajouter"],
  acces: ["Le gérant suit son chat dans son propre espace.", "Créer"],
  abonnement: ["La formule prise par l'entreprise.", "Enregistrer"],
  partager: ["Coché dès qu'un client a écrit.", "Voir le lien"],
};
function Overview({ data: { company, files, stats, missing }, known, dropzone, go, turn, done: doneList, standard, startInstall }: Shared & { data: Dashboard; known: number; dropzone: (big: boolean) => React.ReactNode; go: (v: View) => void; done: boolean[]; standard: boolean; startInstall: () => void }) {
  // Airtel n'a ni gérant ni abonnement à installer.
  const steps = INSTALL.map((s, i) => ({ label: s.title, hint: HINTS[s.view]![0], cta: HINTS[s.view]![1], to: s.view, done: doneList[i]! }))
    .filter((s) => standard || (s.to !== "acces" && s.to !== "abonnement"));
  const done = steps.filter((s) => s.done).length, rate = stats.questions ? Math.round(((stats.questions - stats.missed) / stats.questions) * 100) : null;
  const kpis: { label: string; value: string; sub: string; icon: LucideIcon }[] = [
    { label: "Conversations", value: stats.chats.toLocaleString("fr-FR"), sub: "30 derniers jours", icon: MessagesSquare },
    { label: "Questions posées", value: stats.questions.toLocaleString("fr-FR"), sub: "par les clients", icon: MessageCircleQuestion },
    { label: "Réponses trouvées", value: rate === null ? "—" : `${rate} %`, sub: stats.missed ? `${plural(stats.missed, "question")} sans réponse` : "aucune question manquée", icon: CheckCircle2 },
    { label: "Réponses connues", value: known.toLocaleString("fr-FR"), sub: `dans ${plural(files.length, "fichier")}`, icon: FileText },
  ];
  return (
    <div className="row g-4">
      <div className="col-xl-7 d-flex flex-column gap-4 min-w-0">
        {!files.length && dropzone(true)}
        <div className="row g-3">
          {kpis.map(({ label, value, sub, icon: Icon }) => (
            <div key={label} className="col-6">
              <div className="card h-100"><div className="card-body d-flex gap-3 align-items-start">
                <span aria-hidden className="icon-tile is-sm d-none d-sm-grid"><Icon size={18} /></span>
                <div className="min-w-0"><div className="small text-body-secondary">{label}</div><div className="kpi mt-1" data-testid={`kpi-${label}`}>{value}</div><div className="small text-body-secondary mt-1">{sub}</div></div>
              </div></div>
            </div>
          ))}
        </div>
        <div className="card">
          <div className="card-header d-flex align-items-center gap-3"><h2 className="h6 mb-0 me-auto">Mise en route</h2><span className="small text-body-secondary">{done} sur {steps.length}</span>
            {standard && done < steps.length && <button type="button" className="btn btn-primary btn-sm" onClick={startInstall}>Continuer l&apos;installation</button>}</div>
          <div className="card-body pt-2">
            <div className="progress mb-2" role="progressbar" aria-label="Mise en route" aria-valuenow={done} aria-valuemin={0} aria-valuemax={steps.length}><div className="progress-bar" style={{ width: `${(done / steps.length) * 100}%` }} /></div>
            {steps.map((s, i) => (
              <div key={s.label} className="step">
                <span aria-hidden className={`step-dot ${s.done ? "is-done" : ""}`}>{s.done ? <Check size={15} strokeWidth={3} /> : i + 1}</span>
                <div className="min-w-0 me-auto"><div className={`fw-semibold ${s.done ? "text-body-secondary text-decoration-line-through" : ""}`}>{s.label}</div><div className="small text-body-secondary">{s.hint}</div></div>
                {!s.done && <button type="button" className="btn btn-white btn-sm" onClick={() => go(s.to)}>{s.cta}</button>}
              </div>
            ))}
          </div>
        </div>
        {missing.length > 0 && (
          <div className="card">
            <div className="card-header d-flex align-items-center gap-2"><h2 className="h6 mb-0 me-auto">À compléter</h2><span className="badge rounded-pill text-bg-danger">{missing.length}</span></div>
            <ul className="list-group list-group-flush">
              {missing.slice(0, 3).map((m) => <li key={m.text} className="list-group-item d-flex gap-3 align-items-center py-3"><MessageCircleQuestion aria-hidden size={18} className="text-body-secondary flex-shrink-0" /><span className="me-auto">{m.text}</span>{m.times > 1 && <span className="small text-body-secondary text-nowrap">{m.times} fois</span>}</li>)}
            </ul>
            <div className="card-body py-3"><button type="button" className="btn btn-white btn-sm" onClick={() => go("questions")}>Répondre aux questions</button></div>
          </div>
        )}
      </div>
      <div className="col-xl-5 d-none d-md-block">
        <div className="position-sticky" style={{ top: "1.5rem" }}>
          <p className="small fw-semibold text-body-secondary text-center mb-2">Aperçu en direct{files.length ? " : essayez une question" : ""}</p>
          <Phone slug={company.slug} turn={turn} />
        </div>
      </div>
    </div>
  );
}

function Files({ files, dropzone, busy, act, q }: Shared & { files: Dashboard["files"]; dropzone: (big: boolean) => React.ReactNode }) {
  const [sure, setSure] = useState<string | null>(null);
  if (!files.length) return dropzone(true);
  return (
    <div className="d-flex flex-column gap-4">
      {dropzone(false)}
      <div className="card overflow-hidden">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light"><tr><th scope="col" className="ps-4">Fichier</th><th scope="col" className="d-none d-sm-table-cell">Réponses</th><th scope="col" className="d-none d-md-table-cell">Mis à jour</th><th scope="col" className="pe-4 text-end"><span className="visually-hidden">Actions</span></th></tr></thead>
            <tbody>
              {files.map((f) => {
                const Icon = iconOf(f.name);
                return (
                  <tr key={f.id} data-testid="file" className="file-row">
                    <td className="ps-4 py-3"><div className="d-flex align-items-center gap-3"><span aria-hidden className="icon-tile is-sm"><Icon size={18} /></span><div className="min-w-0"><div className="fw-semibold text-break">{f.name}</div><div className="small text-body-secondary"><span className="badge bg-secondary-subtle text-secondary-emphasis me-1">{kindOf(f.name)}</span><span className="d-sm-none">{plural(f.passages, "réponse")}</span></div></div></div></td>
                    <td className="d-none d-sm-table-cell">{plural(f.passages, "réponse")}</td>
                    <td className="d-none d-md-table-cell text-body-secondary">{date(f.updatedAt)}</td>
                    <td className="pe-4 text-end text-nowrap">
                      {sure === f.id ? (
                        <span className="d-inline-flex gap-2">
                          <button type="button" autoFocus disabled={busy} className="btn btn-danger btn-sm" onClick={() => void act("remove", async () => { await api(`/api/entreprise${q}`, { type: "remove", id: f.id }); return `« ${f.name} » est supprimé.`; })}>Supprimer</button>
                          <button type="button" className="btn btn-white btn-sm" onClick={() => setSure(null)}>Annuler</button>
                        </span>
                      ) : <button type="button" disabled={busy} onClick={() => setSure(f.id)} aria-label={`Supprimer ${f.name}`} className="actions btn btn-white btn-sm"><Trash2 aria-hidden size={16} /></button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <p className="small text-body-secondary mb-0">Pour corriger une réponse, redéposez le fichier modifié sous le même nom : il remplace l&apos;ancien. Le fichier d&apos;origine n&apos;est pas gardé, seulement son texte.</p>
    </div>
  );
}

function Questions({ missing, stats, busy, act, go, q }: Shared & { missing: Dashboard["missing"]; stats: Dashboard["stats"]; go: (v: View) => void }) {
  if (!missing.length) {
    return (
      <div className="card"><div className="card-body text-center py-5">
        <span aria-hidden className="icon-tile is-done mx-auto mb-3" style={{ width: "3.5rem", height: "3.5rem", borderRadius: "1rem" }}><CheckCircle2 size={26} /></span>
        <h2 className="h5">Le chat a su répondre à tout</h2>
        <p className="text-body-secondary mb-0">{stats.questions ? `${plural(stats.questions, "question")} sur 30 jours, aucune restée sans réponse.` : "Les questions restées sans réponse s'afficheront ici."}</p>
        {!stats.questions && <button type="button" className="btn btn-white mt-3" onClick={() => go("partager")}>Voir le lien</button>}
      </div></div>
    );
  }
  return (
    <div className="d-flex flex-column gap-3" style={{ maxWidth: 820 }}>
      {missing.map((m) => <Missing key={m.text} question={m.text} times={m.times} busy={busy}
        onAnswer={(answer) => void act("answer", async () => { await api(`/api/entreprise${q}`, { type: "answer", question: m.text, answer }); return "Réponse ajoutée au chat."; })}
        onIgnore={() => void act("ignore", async () => { await api(`/api/entreprise${q}`, { type: "ignore", question: m.text }); return null; })} />)}
    </div>
  );
}

function Missing({ question, times, busy, onAnswer, onIgnore }: { question: string; times: number; busy: boolean; onAnswer: (a: string) => void; onIgnore: () => void }) {
  const [answer, setAnswer] = useState("");
  return (
    <form data-testid="missing" className="card" onSubmit={(e) => { e.preventDefault(); if (answer.trim()) onAnswer(answer.trim()); }}>
      <div className="card-body">
        <div className="d-flex gap-3 align-items-start mb-3">
          <span aria-hidden className="icon-tile is-sm"><MessageCircleQuestion size={18} /></span>
          <div className="min-w-0 me-auto"><div className="small text-body-secondary">Un client a demandé{times > 1 ? `, ${times} fois` : ""}</div><div className="fw-semibold fs-6">{question}</div></div>
        </div>
        <textarea rows={2} maxLength={2000} aria-label={`Réponse à : ${question}`} placeholder="Écrivez la réponse que le chat donnera" className="form-control" value={answer} onChange={(e) => setAnswer(e.target.value)} style={{ fieldSizing: "content" } as React.CSSProperties} />
        <div className="d-flex gap-2 mt-3"><button className="btn btn-primary" disabled={busy || !answer.trim()}>Répondre</button><button type="button" className="btn btn-white" disabled={busy} onClick={onIgnore}>Ignorer</button></div>
      </div>
    </form>
  );
}

function Look({ company, logo, busy, act, turn, q }: Shared) {
  const [look, setLook] = useState({ name: company.name, color: company.color, contact: company.contact });
  const dirty = look.name !== company.name || look.color !== company.color || look.contact !== company.contact;
  const chooseLogo = (file: File | undefined) => file && act("logo", async () => {
    const { png, color } = await readLogo(file).catch(() => { throw new Error("Image illisible. Choisissez un logo PNG, JPEG ou WebP."); });
    await sendFile(`/api/entreprise/logo${q}`, png);
    if (color) { const next = { ...look, color }; await api(`/api/entreprise${q}`, { type: "look", ...next }); setLook(next); }
    return color ? "Logo en place. Le chat a pris sa couleur." : "Logo en place.";
  });
  return (
    <div className="row g-4">
      <div className="col-lg-7">
        <form className="card" onSubmit={(e) => { e.preventDefault(); void act("look", async () => { await api(`/api/entreprise${q}`, { type: "look", ...look }); return "Apparence enregistrée."; }); }}>
          <div className="card-body d-flex flex-column gap-4">
            <div>
              <div className="form-label fw-semibold">Logo</div>
              <div className="d-flex flex-wrap align-items-center gap-3">
                <CompanyFace company={{ logo }} className="size-16" />
                <label className="btn btn-white"><ImagePlus aria-hidden size={18} />{company.hasLogo ? "Changer le logo" : "Ajouter le logo"}
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="visually-hidden" disabled={busy} onChange={(e) => { void chooseLogo(e.target.files?.[0]); e.target.value = ""; }} /></label>
                {company.hasLogo && <button type="button" disabled={busy} className="btn btn-link text-body-secondary" onClick={() => void act("logo", async () => { await sendFile(`/api/entreprise/logo${q}`, null); return "Logo retiré."; })}>Retirer</button>}
              </div>
              <div className="form-text">PNG, JPEG ou WebP. Le chat prend la couleur du logo.</div>
            </div>
            <div><label htmlFor="nom" className="form-label fw-semibold">Nom affiché</label><input id="nom" required minLength={2} maxLength={60} className="form-control" value={look.name} onChange={(e) => setLook({ ...look, name: e.target.value })} /></div>
            <fieldset>
              <legend className="form-label fw-semibold fs-6">Couleur</legend>
              <div className="d-flex flex-wrap align-items-center gap-2">
                {COLORS.map((c) => (
                  <label key={c} className="swatch" style={{ background: c, color: c }}>
                    <input type="radio" name="couleur" value={c} checked={look.color === c} onChange={() => setLook({ ...look, color: c })} aria-label={`Couleur ${c}`} className="visually-hidden" />
                    {look.color === c && <Check aria-hidden size={18} color="#fff" strokeWidth={3} />}
                  </label>
                ))}
                <label className="d-flex align-items-center gap-2 ms-1 small text-body-secondary">Autre<input type="color" value={look.color} onChange={(e) => setLook({ ...look, color: e.target.value })} className="form-control form-control-color" /></label>
              </div>
            </fieldset>
            <div><label htmlFor="contact" className="form-label fw-semibold">Contact</label><input id="contact" maxLength={200} className="form-control" aria-describedby="contact-hint" placeholder="Téléphone, WhatsApp ou adresse" value={look.contact} onChange={(e) => setLook({ ...look, contact: e.target.value })} />
              <div id="contact-hint" className="form-text">Donné au client quand le chat n&apos;a pas la réponse.</div></div>
          </div>
          <div className="card-footer bg-white d-flex justify-content-end gap-2 py-3">
            {dirty && <button type="button" className="btn btn-white" onClick={() => setLook({ name: company.name, color: company.color, contact: company.contact })}>Annuler</button>}
            <button className="btn btn-primary" disabled={busy || !dirty}>Enregistrer</button>
          </div>
        </form>
      </div>
      <div className="col-lg-5 d-none d-lg-block"><div className="position-sticky" style={{ top: "1.5rem" }}><p className="small fw-semibold text-body-secondary text-center mb-2">Aperçu en direct</p><Phone slug={company.slug} turn={turn} /></div></div>
    </div>
  );
}

function Share({ link, qr, name, slug }: { link: string; qr: string; name: string; slug: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => void navigator.clipboard?.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => {});
  const ideas = [
    ["WhatsApp", "Dans le statut, et en message d'accueil automatique de WhatsApp Business."],
    ["Facebook et Instagram", "Dans la description de la page et en publication épinglée."],
    ["Au comptoir", "Imprimez le QR code : le client le scanne en attendant."],
    ["Site et cartes de visite", "Un bouton « Posez-nous vos questions »."],
  ].filter(([t]) => QR_LIEN || t !== "Au comptoir");
  return (
    <div className="row g-4">
      <div className={`${QR_LIEN ? "col-lg-7" : "col-12"} d-flex flex-column gap-4`}>
        <div className="card"><div className="card-body">
          <label htmlFor="lien" className="form-label fw-semibold">Lien du chat de {name}</label>
          <div className="input-group input-group-lg">
            <input id="lien" data-testid="link" readOnly className="form-control fs-6" value={link} onFocus={(e) => e.target.select()} />
            <button type="button" className="btn btn-primary" onClick={copy}>{copied ? <Check aria-hidden size={18} /> : <Copy aria-hidden size={18} />}{copied ? "Copié" : "Copier"}</button>
          </div>
          <div className="d-flex flex-wrap gap-2 mt-3">
            <a href={`https://wa.me/?text=${encodeURIComponent(`Posez vos questions à ${name} : ${link}`)}`} target="_blank" rel="noreferrer" className="btn btn-white"><MessagesSquare aria-hidden size={17} />Envoyer sur WhatsApp</a>
            <a href={`/c/${slug}`} target="_blank" rel="noreferrer" className="btn btn-white"><ExternalLink aria-hidden size={17} />Ouvrir</a>
          </div>
        </div></div>
        <div className="card">
          <div className="card-header"><h2 className="h6 mb-0">Conseils à donner à l&apos;entreprise</h2></div>
          <ul className="list-group list-group-flush">{ideas.map(([t, d]) => <li key={t} className="list-group-item py-3"><div className="fw-semibold">{t}</div><div className="small text-body-secondary">{d}</div></li>)}</ul>
        </div>
      </div>
      {QR_LIEN && <div className="col-lg-5">
        <div className="card text-center"><div className="card-body py-4">
          <span aria-hidden className="icon-tile mx-auto mb-2"><QrCode size={20} /></span>
          <h2 className="h6">QR code</h2>
          {/* eslint-disable-next-line @next/next/no-img-element -- image générée sur le serveur */}
          <img src={qr} alt={`QR code du chat de ${name}`} className="qr d-block mx-auto my-3" />
          <a href={qr} download={`qr-${slug}.png`} className="btn btn-primary"><Download aria-hidden size={18} />Télécharger</a>
        </div></div>
      </div>}
    </div>
  );
}
