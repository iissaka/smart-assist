"use client";
import { FileUp, Plus, ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Badge, Field, Notice } from "@/components/ui";
import { LOCALE_NAMES, LOCALES } from "@/i18n/locales";
import { api, messageOf } from "@/lib/api";
import { date } from "@/lib/format";
import type { DocumentRow } from "@/server/rag/documents";

const DOMAINS = [["sim_identification", "Identification SIM"], ["airtel_money", "Airtel Money"], ["bundles_recharge", "Forfaits et recharges"], ["esim", "eSIM"], ["connectivity", "Réseau et Internet"], ["products_info", "Produits et services"], ["other", "Autre demande"]] as const;
const FLAGS: Record<string, string> = { ignorer_instructions: "demande d'ignorer les consignes", usurpation_systeme: "imite une consigne système", changement_role: "tente de changer le rôle de l'assistant", collecte_secret: "demande un code secret", exfiltration: "cherche à extraire des informations internes", contenu_actif: "contient du code actif", texte_invisible: "contient des caractères invisibles" };
const STATUS = { draft: ["wait", "Brouillon"], validated: ["done", "Validé"], archived: ["off", "Archivé"] } as const;
const blank = { id: null as string | null, slug: "", locale: "fr", domain: "sim_identification", title: "", content: "", simpleSummary: "", isGuide: false, sourceLabel: "" };

export function DocumentManager({ docs }: { docs: DocumentRow[] }) {
  const router = useRouter();
  const [form, setForm] = useState<typeof blank | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const open = (f: typeof blank) => { setForm(f); setError(null); setInfo(null); top.current?.scrollIntoView({ block: "start" }); };
  const run = async (data: object, then: (r: { flags?: string[] }) => void) => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try { then(await api<{ flags?: string[] }>("/api/admin/documents", data)); router.refresh(); } catch (e) { setError(messageOf(e)); }
    setBusy(false);
  };
  const set = <K extends keyof typeof blank>(k: K, x: (typeof blank)[K]) => setForm((f) => f && { ...f, [k]: x });
  const load = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 60_000) return setError("Fichier trop volumineux : 60 Ko au maximum.");
    const content = (await file.text()).replace(/\r\n/g, "\n").trim();
    const name = file.name.replace(/\.(txt|md)$/i, "");
    open({ ...blank, content, title: name, slug: name.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), sourceLabel: `Import du fichier ${file.name}`.slice(0, 200) });
  };
  return (
    <div ref={top} className="scroll-mt-4">
      <div className="mb-4 flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={() => open(blank)}><Plus aria-hidden className="size-4" />Rédiger un document</button>
        <label className="btn btn-line cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-work"><FileUp aria-hidden className="size-4" />Importer un fichier .txt ou .md<input type="file" accept=".txt,.md,text/plain,text/markdown" className="sr-only" onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ""; }} /></label>
      </div>
      {error && <div className="mb-4"><Notice tone="error" role="alert">{error}</Notice></div>}
      {info && <div className="mb-4"><Notice tone={info.startsWith("Attention") ? "warn" : "ok"} role="status">{info}</Notice></div>}
      {form && (
        <form className="card mb-6 grid gap-4 p-5 sm:grid-cols-2" onSubmit={(e) => {
          e.preventDefault();
          void run({ type: "save", ...form, simpleSummary: form.simpleSummary || null }, (r) => {
            setForm(null);
            setInfo(r.flags?.length ? `Attention, document enregistré mais bloqué : il ${r.flags.map((f) => FLAGS[f] ?? f).join(", ")}.` : "Brouillon enregistré. Relisez-le, puis validez-le pour que le conseiller l'utilise.");
          });
        }}>
          <h2 className="text-xl font-bold sm:col-span-2">{form.id ? "Modifier le document" : "Nouveau document"}</h2>
          <div className="sm:col-span-2"><Field label="Titre" htmlFor="d-titre"><input id="d-titre" required minLength={3} maxLength={200} className="field" value={form.title} onChange={(e) => set("title", e.target.value)} /></Field></div>
          <Field label="Domaine" htmlFor="d-domaine"><select id="d-domaine" className="field" value={form.domain} onChange={(e) => set("domain", e.target.value)}>{DOMAINS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Langue" htmlFor="d-langue"><select id="d-langue" className="field" value={form.locale} onChange={(e) => set("locale", e.target.value)}>{LOCALES.map((l) => <option key={l} value={l}>{LOCALE_NAMES[l]}</option>)}</select></Field>
          <Field label="Identifiant" hint="Le même pour toutes les langues d'un document" htmlFor="d-slug"><input id="d-slug" required pattern="[a-z0-9\-]{3,60}" className="field" value={form.slug} onChange={(e) => set("slug", e.target.value)} /></Field>
          <Field label="Source officielle" htmlFor="d-source"><input id="d-source" required minLength={3} maxLength={200} className="field" value={form.sourceLabel} onChange={(e) => set("sourceLabel", e.target.value)} /></Field>
          <div className="sm:col-span-2"><Field label="Contenu" hint="Séparez les paragraphes par une ligne vide. Pour une procédure, un paragraphe correspond à une étape." htmlFor="d-contenu"><textarea id="d-contenu" required minLength={20} maxLength={20000} rows={9} className="field" value={form.content} onChange={(e) => set("content", e.target.value)} /></Field></div>
          <div className="sm:col-span-2"><Field label="Version simple (facultatif)" hint="Utilisée quand le client demande une explication plus simple" htmlFor="d-simple"><textarea id="d-simple" maxLength={1000} rows={2} className="field" value={form.simpleSummary} onChange={(e) => set("simpleSummary", e.target.value)} /></Field></div>
          <label className="flex min-h-11 items-center gap-3 sm:col-span-2"><input type="checkbox" className="size-5 accent-brand" checked={form.isGuide} onChange={(e) => set("isGuide", e.target.checked)} />Procédure à suivre étape par étape</label>
          <div className="flex gap-2 sm:col-span-2"><button className="btn btn-primary" disabled={busy}>Enregistrer le brouillon</button><button type="button" className="btn btn-line" onClick={() => setForm(null)}>Annuler</button></div>
        </form>
      )}
      <ul className="card divide-y divide-line">
        {docs.map((d) => {
          const [tone, label] = STATUS[d.status];
          return (
            <li key={d.id} className="p-4" data-testid="document">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 basis-80">
                  <p className="flex flex-wrap items-center gap-2"><span className="text-lg font-bold">{d.title}</span><Badge tone={tone}>{label}</Badge></p>
                  <p className="text-[15px] text-muted">{DOMAINS.find(([v]) => v === d.domain)?.[1]}, {LOCALE_NAMES[d.locale as keyof typeof LOCALE_NAMES] ?? d.locale}, version {d.version}. {d.source_label}.{d.validated_at && ` Validé le ${date(d.validated_at)}.`}</p>
                  {d.injection_flags.length > 0 && <p className="mt-1 flex items-start gap-1.5 font-semibold text-brand-dark"><ShieldAlert aria-hidden className="mt-1 size-4 shrink-0" />Validation bloquée : ce texte {d.injection_flags.map((f) => FLAGS[f] ?? f).join(", ")}.</p>}
                  <details className="mt-1 text-[15px]"><summary className="w-fit font-semibold underline decoration-line-strong underline-offset-4">Lire</summary><p className="mt-2 max-w-[75ch] whitespace-pre-line">{d.content}</p></details>
                </div>
                <div className="flex flex-wrap gap-2">
                  {d.status !== "validated" && <button type="button" disabled={busy || d.injection_flags.length > 0} className="btn btn-soft" onClick={() => void run({ type: "status", id: d.id, status: "validated" }, () => setInfo(`« ${d.title} » est maintenant utilisé par le conseiller.`))}>Valider</button>}
                  <button type="button" className="btn btn-line" onClick={() => open({ id: d.id, slug: d.slug, locale: d.locale, domain: d.domain, title: d.title, content: d.content, simpleSummary: d.simple_summary ?? "", isGuide: d.is_guide, sourceLabel: d.source_label })}>Modifier</button>
                  {d.status === "validated" && <button type="button" disabled={busy} className="btn btn-quiet" onClick={() => void run({ type: "status", id: d.id, status: "archived" }, () => setInfo(`« ${d.title} » n'est plus utilisé par le conseiller.`))}>Archiver</button>}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
