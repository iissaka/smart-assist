"use client";
import { ArrowLeft, BadgeCheck, CalendarClock, CircleArrowRight, Lightbulb, Lock, MapPin, ShieldCheck, Tag, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, Field, Notice, StatusBadge } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { date, dateTime, elapsed, time } from "@/lib/format";
import { EVENT, OUTCOME, PRIORITY } from "@/lib/labels";
import type { CaseFull } from "@/server/cases/staff";
import { blockedReason, closableOutcomes, type CaseAction, type Outcome, type StaffFacts } from "@/server/cases/status";

type Tab = "resume" | "conversation" | "historique";
const STEP_RESULT = { unresolved: "faite, sans succès", resolved: "faite, résolu", skipped: "non faite" } as const;

export function CaseFile({ c, me }: { c: CaseFull; me: StaffFacts }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("resume");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<"request_info" | "close" | null>(null);
  const [message, setMessage] = useState("");
  const [note, setNote] = useState("");
  const outcomes = closableOutcomes(c.status, !!c.arrivedAt);
  const [outcome, setOutcome] = useState<Outcome | "">("");
  const [reason, setReason] = useState("");
  const [recollect, setRecollect] = useState("");

  const run = async (data: object, then: () => void = () => {}) => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/staff/cases/${c.id}`, data);
      then();
      router.refresh();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  const can = (a: CaseAction) => blockedReason(a, c, me) === null;
  const act = (action: CaseAction) => void run({ type: "action", action });

  // L'étape suivante attendue porte le bouton principal ; les autres restent secondaires.
  const main: [CaseAction, string] | null =
    c.status === "submitted" ? ["accept", "Accepter la prise en charge"]
    : c.status === "accepted" ? (c.arrivedAt ? ["start", "Commencer le traitement"] : ["arrive", "Enregistrer l'arrivée du client"])
    : c.status === "info_requested" ? ["resume", "Reprendre le dossier"] : null;
  const readOnly = me.role === "admin";
  const colleague = c.status !== "closed" && c.assignedTo && c.assignedTo !== me.userId;
  const d = c.details;
  const missing = c.checklist.filter((k) => k.required && !k.doneAt).length;

  const tabs: [Tab, string][] = [["resume", "Résumé"], ["conversation", "Conversation"], ["historique", "Historique"]];
  const facts: [LucideIcon, string, string][] = [
    [MapPin, "Point de service", c.pointName],
    [Tag, "Catégorie", c.serviceLabel],
    [BadgeCheck, "Envoyé par", c.consent ? "Le client, en choisissant ce point" : "Le guichet, sans dossier préparé"],
    [CalendarClock, "Reçu le", dateTime(c.submittedAt)],
  ];

  return (
    <>
      <Link href="/agent/dossiers" className="inline-flex min-h-9 items-center gap-1.5 text-[15px] font-semibold text-muted hover:text-ink"><ArrowLeft aria-hidden className="size-4" />Dossiers de visite</Link>
      <header className="card mt-1 p-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="num text-[28px] font-bold leading-tight">{c.reference}</h1>
          <StatusBadge status={c.status} />
          {c.priority !== "normal" && <Badge tone={c.priority === "high" ? "alert" : "wait"}>Priorité {PRIORITY[c.priority].toLowerCase()}</Badge>}
          {c.arrivedAt && c.status !== "closed" && <Badge tone="alert">Client présent depuis {time(c.arrivedAt)}</Badge>}
        </div>
        <p className="mt-1 text-muted">{c.status !== "closed" && `Valable jusqu'au ${date(c.expiresAt)}. `}{c.assigneeName && `Suivi par ${c.assigneeName.replace(" (fictif)", "")}. `}{c.locale === "ha" && "Conversation en haoussa."}</p>

        <div className="mt-4 flex flex-wrap gap-2">
          {main && !readOnly && <button type="button" disabled={busy || !can(main[0])} className="btn btn-primary" onClick={() => act(main[0])}>{main[1]}</button>}
          {main?.[0] !== "arrive" && can("arrive") && <button type="button" disabled={busy} className="btn btn-line" onClick={() => act("arrive")}>Enregistrer l&apos;arrivée du client</button>}
          {can("request_info") && <button type="button" aria-expanded={panel === "request_info"} className="btn btn-line" onClick={() => setPanel(panel === "request_info" ? null : "request_info")}>Demander un complément</button>}
          {can("close") && <button type="button" aria-expanded={panel === "close"} className={`btn ${c.status === "in_progress" ? "btn-primary" : "btn-line"}`} onClick={() => { setPanel(panel === "close" ? null : "close"); setOutcome(outcomes.length === 1 ? outcomes[0]! : ""); }}>{outcomes[0] === "no_show" ? "Client non venu" : "Clôturer le dossier"}</button>}
        </div>
        {readOnly && <p className="text-[15px] text-muted">Consultation seule. Le traitement revient aux agents du point de service.</p>}
        {colleague && me.role === "agent" && <p className="mt-3 text-[15px] text-muted">Ce dossier est suivi par un collègue. Vous pouvez le consulter et ajouter une note.</p>}
        {error && <div className="mt-3"><Notice tone="error" role="alert">{error}</Notice></div>}

        {panel === "request_info" && (
          <form className="mt-4 max-w-2xl space-y-3 border-t border-line pt-4" onSubmit={(e) => { e.preventDefault(); void run({ type: "action", action: "request_info", message }, () => { setPanel(null); setMessage(""); }); }}>
            <Field label="Information à demander au client" hint="Posez la question au client, sur place ou par téléphone. Cette demande reste dans le dossier. Jamais de PIN, d'OTP ou de mot de passe." htmlFor="complement"><textarea id="complement" required autoFocus rows={2} maxLength={1000} className="field" value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
            <button className="btn btn-primary" disabled={busy || !message.trim()}>Mettre en attente</button>
          </form>
        )}
        {panel === "close" && (
          <form className="mt-4 max-w-2xl space-y-4 border-t border-line pt-4" onSubmit={(e) => { e.preventDefault(); void run({ type: "action", action: "close", outcome, reason, recollectMinutes: recollect === "" ? null : Number(recollect) }, () => setPanel(null)); }}>
            <Field label="Résultat" htmlFor="resultat">
              <select id="resultat" required className="field" value={outcome} onChange={(e) => setOutcome(e.target.value as Outcome)}>
                <option value="" disabled>Choisir le résultat</option>{outcomes.map((o) => <option key={o} value={o}>{OUTCOME[o]}</option>)}
              </select>
            </Field>
            {outcome === "resolved" && missing > 0 && <Notice tone="warn">Vérifications obligatoires encore à cocher : {missing}.</Notice>}
            <Field label="Motif de clôture" htmlFor="motif-cloture"><textarea id="motif-cloture" required rows={2} maxLength={1000} className="field" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
            {outcomes[0] !== "no_show" && (
              <Field label="Minutes passées à redemander des informations" hint="Facultatif. Sert à mesurer l'utilité du dossier préparé." htmlFor="minutes"><input id="minutes" type="number" min={0} max={240} inputMode="numeric" className="field max-w-32" value={recollect} onChange={(e) => setRecollect(e.target.value)} /></Field>
            )}
            <button className="btn btn-primary" disabled={busy || !outcome || !reason.trim()}>Clôturer</button>
          </form>
        )}
      </header>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="min-w-0 space-y-5">
          <div className="card overflow-hidden">
            <div role="tablist" aria-label="Contenu du dossier" className="flex overflow-x-auto border-b border-line px-2 sm:px-4" onKeyDown={(e) => {
              const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
              if (!step) return;
              const next = tabs[(tabs.findIndex(([k]) => k === tab) + step + tabs.length) % tabs.length]![0];
              setTab(next);
              document.getElementById(`onglet-${next}`)?.focus();
            }}>
              {tabs.map(([k, label]) => (
                <button key={k} id={`onglet-${k}`} type="button" role="tab" aria-selected={tab === k} aria-controls="panneau" tabIndex={tab === k ? 0 : -1} onClick={() => setTab(k)}
                  className={`min-h-13 whitespace-nowrap border-b-[3px] px-3 font-semibold sm:px-5 ${tab === k ? "border-brand text-brand-dark" : "border-transparent text-muted hover:text-ink"}`}>{label}</button>
              ))}
            </div>
            <div id="panneau" role="tabpanel" aria-labelledby={`onglet-${tab}`}>
              {tab === "resume" && (
                <>
                  <div className="p-4 sm:p-5">
                    <div className="flex gap-3.5 rounded-2xl bg-brand-tint p-4 sm:p-5">
                      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-brand"><Lightbulb className="size-6" /></span>
                      <div className="min-w-0">
                        <h2 className="text-lg font-bold">Résumé de la demande</h2>
                        <p className="mt-0.5 text-[17px] leading-relaxed" data-testid="summary">{c.summary || "Contenu effacé selon la politique de conservation."}</p>
                        <p className="mt-1.5 text-sm text-muted">{c.summaryProvider === "agent" ? "Saisi au guichet." : "Résumé automatique de ce que le client a déclaré. À confirmer avec lui."}</p>
                      </div>
                    </div>
                    <div className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2">
                      <div>
                        <h3 className="font-bold">Informations clés</h3>
                        <dl className="mt-2 space-y-2 text-[15px]">
                          {facts.map(([Icon, label, value]) => <div key={label} className="flex items-start gap-2.5"><Icon aria-hidden className="mt-0.5 size-4.5 shrink-0 text-brand" /><dt className="text-muted">{label} :</dt><dd className="min-w-0 font-semibold">{value}</dd></div>)}
                        </dl>
                      </div>
                      <div>
                        <h3 className="font-bold">Prochaine étape</h3>
                        <p className="mt-2 flex items-start gap-2.5 text-[15px]"><CircleArrowRight aria-hidden className="mt-0.5 size-4.5 shrink-0 text-done" />{c.recommendedAction || "—"}</p>
                        <p className="mt-2 text-sm text-muted">Priorité {PRIORITY[c.priority].toLowerCase()} : {c.priorityReason}</p>
                      </div>
                    </div>
                  </div>
                  {d.toVerify && (
                    <div className="grid border-t border-line sm:grid-cols-2">
              <Column title="Déclaré par le client" note="Non vérifié">
                {[...(d.declared ?? []), ...(d.clientWords ?? []).map((w) => `« ${w} »`)]}
              </Column>
              <Column title="Expliqué par le conseiller IA" note="Inutile de le répéter" right>
                {[...(d.explained ?? []), ...(d.stepsDone ?? []).map((s) => `${s.label} (${STEP_RESULT[s.result]}, selon le client)`)]}
              </Column>
              <Column title="Reste à vérifier" tone="text-wait" top>{d.toVerify}</Column>
              <Column title="Réservé à un agent habilité" tone="text-brand-dark" icon top right>{d.agentOnly ?? []}</Column>
              {!!d.questionsAsked?.length && (
                <details className="border-t border-line px-5 py-3 sm:col-span-2">
                  <summary className="w-fit font-semibold underline decoration-line-strong underline-offset-4">Questions déjà posées ({d.questionsAsked.length})</summary>
                  <ul className="mt-2 space-y-1 text-muted">{d.questionsAsked.map((q) => <li key={q}>{q}</li>)}</ul>
                </details>
              )}
                    </div>
                  )}
                </>
              )}
              {tab === "conversation" && (
                <div className="p-5">
                  {c.origin !== "prepared" ? <p className="text-muted">Visite sans dossier préparé : il n&apos;y a pas eu de conversation.</p>
                    : c.transcript ? (
                      <ol className="max-h-[36rem] space-y-3 overflow-y-auto pr-2" tabIndex={0} aria-label="Messages">
                        {c.transcript.map((m, i) => (
                          <li key={i} className={`w-fit max-w-[85%] whitespace-pre-line rounded-card px-4 py-2.5 ${m.role === "client" ? "ml-auto rounded-tr-md bg-brand-tint" : "rounded-tl-md bg-bubble"}`}>
                            <span className="block text-sm font-semibold text-muted">{m.role === "client" ? "Client" : "Conseiller IA"}</span>{m.content}
                          </li>
                        ))}
                      </ol>
                    ) : <p className="flex items-center gap-2 text-muted"><Lock aria-hidden className="size-4 shrink-0" />La conversation reste privée : seul le résumé est transmis.</p>}
                </div>
              )}
              {tab === "historique" && (
                <div className="p-5">
                  <ol className="space-y-4 border-l-2 border-line pl-5 text-[15px]">{c.events.map((e) => <li key={e.id} className="relative"><span aria-hidden className="absolute -left-[27px] top-1.5 size-3 rounded-full border-2 border-white bg-brand" /><span className="block font-semibold">{EVENT[e.type] ?? e.type}</span><span className="num text-sm text-muted">{dateTime(e.at)}{e.actorName && `, ${e.actorName.replace(" (fictif)", "")}`}</span></li>)}</ol>
                  <p className="mt-5 border-t border-line pt-3 text-[15px] text-muted">{c.consent ? `Demande envoyée par le client le ${dateTime(c.consent.grantedAt)} : ${c.consent.scopes.includes("transcript") ? "résumé et historique" : "résumé seul"}.` : "Visite sans dossier préparé : aucune donnée transmise par le conseiller."}</p>
                </div>
              )}
            </div>
          </div>

          {c.messages.length > 0 && (
            <section className="card p-5">
              <h2 className="text-lg font-bold">Compléments demandés</h2>
              <ul className="mt-3 space-y-2">{c.messages.map((m) => <li key={m.id} className="whitespace-pre-line rounded-2xl bg-bubble px-4 py-2.5">{m.body}<span className="block text-sm text-muted">{dateTime(m.at)}</span></li>)}</ul>
            </section>
          )}
        </div>

        <div className="space-y-5">
          <section className="card p-5">
            <h2 className="text-lg font-bold">Prise en charge</h2>
            <p className="text-[15px] text-muted">{c.status === "in_progress" ? "Cochez au fur et à mesure." : c.status === "closed" ? "Dossier clôturé." : "Disponible dès le début du traitement."}</p>
            <ul className="mt-2">
              {c.checklist.map((k) => (
                <li key={k.id}>
                  <label className="flex min-h-11 items-start gap-3 py-2">
                    <input type="checkbox" checked={!!k.doneAt} disabled={busy || readOnly || c.status !== "in_progress" || (!!colleague && me.role !== "supervisor")} onChange={(e) => void run({ type: "checklist", itemId: k.id, done: e.target.checked })} className="mt-0.5 size-5 shrink-0 accent-brand" />
                    <span>{k.label}{!k.required && <span className="text-muted"> (facultatif)</span>}
                      {k.agentOnly && <span className="flex items-center gap-1 text-sm text-brand-dark"><ShieldCheck aria-hidden className="size-3.5" />Agent habilité</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>

          {c.status === "closed" && (
            <section className="card p-5">
              <h2 className="text-lg font-bold">Clôture</h2>
              <p className="mt-1 font-semibold">{c.outcome && OUTCOME[c.outcome]}</p>
              {c.closingReason && <p>{c.closingReason}</p>}
              {c.startedAt && c.closedAt && <p className="text-muted">Traité en {elapsed(c.startedAt, c.closedAt)}.</p>}
              {c.feedback && <p className="mt-2">Avis du client : {c.feedback.rating} sur 5{c.feedback.comment && `, « ${c.feedback.comment} »`}</p>}
            </section>
          )}

          <section className="card p-5">
            <h2 className="text-lg font-bold">Notes internes</h2>
            <p className="flex items-center gap-1.5 text-[15px] text-muted"><Lock aria-hidden className="size-4 shrink-0" />Jamais visibles par le client.</p>
            {!readOnly && <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); void run({ type: "note", body: note }, () => setNote("")); }}>
              <label htmlFor="note" className="sr-only">Nouvelle note</label>
              <textarea id="note" rows={2} maxLength={2000} className="field" placeholder="Ajouter une note" value={note} onChange={(e) => setNote(e.target.value)} />
              <button className="btn btn-line" disabled={busy || !note.trim()}>Ajouter la note</button>
            </form>}
            {readOnly && !c.notes.length && <p className="mt-2 text-muted">Aucune note.</p>}
            <ul className="mt-3 space-y-3">{c.notes.map((n) => <li key={n.id}><span className="block whitespace-pre-line">{n.body}</span><span className="text-sm text-muted">{n.author?.replace(" (fictif)", "")}, {dateTime(n.at)}</span></li>)}</ul>
          </section>
        </div>
      </div>
    </>
  );
}

function Column({ title, note, children, tone = "", icon = false, top = false, right = false }: { title: string; note?: string; children: string[]; tone?: string; icon?: boolean; top?: boolean; right?: boolean }) {
  return (
    <div className={`p-5 ${top ? "border-t border-line" : ""} ${right ? "border-line max-sm:border-t sm:border-l" : ""}`}>
      <h3 className={`flex items-center gap-1.5 font-bold ${tone}`}>{icon && <ShieldCheck aria-hidden className="size-4" />}{title}</h3>
      {note && <p className="text-sm text-muted">{note}</p>}
      {children.length ? <ul className="mt-2 list-disc space-y-1 pl-4 marker:text-line-strong">{children.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="mt-2 text-muted">Rien à signaler</p>}
    </div>
  );
}
