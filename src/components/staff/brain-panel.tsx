"use client";
import { Check, GraduationCap, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, Notice } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { LABEL_NAMES, LABELS, type Label } from "@/server/ai/brain/labels";
import type { Guess } from "@/server/ai/brain/net";
import type { Lesson, ToLearn } from "@/server/ai/learning";

const percent = (p: number) => `${Math.round(p * 100)} %`;
const Choice = ({ id, value, onChange, label }: { id: string; value: Label; onChange: (l: Label) => void; label: string }) => (
  <select id={id} aria-label={label} className="field sm:w-72" value={value} onChange={(e) => onChange(e.target.value as Label)}>{LABELS.map((l) => <option key={l} value={l}>{LABEL_NAMES[l]}</option>)}</select>
);

export function BrainPanel({ doubts, lessons, pending }: { doubts: ToLearn[]; lessons: Lesson[]; pending: number }) {
  const router = useRouter();
  const [phrase, setPhrase] = useState("");
  const [guesses, setGuesses] = useState<{ text: string; list: Guess[] } | null>(null);
  const [fix, setFix] = useState<Label>("unknown");
  const [picked, setPicked] = useState<Record<string, Label>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ tone: "ok" | "error" | "warn"; text: string } | null>(null);

  const call = async (what: string, command: object, then?: (r: never) => void) => {
    setBusy(what);
    setNote(null);
    try {
      then?.(await api<never>("/api/admin/ia", command));
      router.refresh();
    } catch (e) { setNote({ tone: "error", text: messageOf(e) }); }
    setBusy(null);
  };
  const tryIt = () => call("try", { type: "try", text: phrase }, (r: { guesses: Guess[] }) => { setGuesses({ text: phrase.trim(), list: r.guesses }); setFix(r.guesses[0]!.label); });
  const teach = (text: string, label: Label | null) => call(text, { type: "teach", text, label }, () => { if (label) setNote({ tone: "ok", text: "Phrase retenue. Elle comptera au prochain entraînement." }); });
  const train = () => call("train", { type: "train" }, (r: { accepted: boolean; control: number; learned: number }) => setNote(r.accepted
    ? { tone: "ok", text: `Nouveau modèle en service : ${percent(r.control)} de réussite sur les phrases de contrôle, ${r.learned} phrase${r.learned > 1 ? "s" : ""} de l'agence apprise${r.learned > 1 ? "s" : ""}.` }
    : { tone: "warn", text: `Modèle refusé : il tombe à ${percent(r.control)} sur les phrases de contrôle. L'ancien reste en service. Vérifiez les phrases ajoutées.` }));

  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <section className="card p-5" aria-labelledby="essai">
        <h2 id="essai" className="text-xl font-bold">Essayer une phrase</h2>
        <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void tryIt(); }}>
          <div className="min-w-0 flex-1 basis-64"><Field label="Ce que dirait un client" htmlFor="phrase"><input id="phrase" required maxLength={1000} className="field" value={phrase} onChange={(e) => setPhrase(e.target.value)} /></Field></div>
          <button className="btn btn-primary" disabled={!!busy || !phrase.trim()}>Analyser</button>
        </form>
        {guesses && (
          <div className="mt-4" data-testid="guesses">
            <ul className="space-y-2.5">
              {guesses.list.map((g, i) => (
                <li key={g.label}>
                  <p className="flex justify-between gap-4"><span className={i ? "" : "font-bold"}>{LABEL_NAMES[g.label]}</span><span className="tabular-nums">{percent(g.p)}</span></p>
                  <div className="mt-1 h-2 rounded-full bg-canvas"><div className={`h-2 rounded-full ${i ? "bg-line-strong/50" : "bg-brand"}`} style={{ width: `${Math.max(1, g.p * 100)}%` }} /></div>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4"><Choice id="fix" label="Bon sens de la phrase" value={fix} onChange={setFix} /><button type="button" className="btn btn-line" disabled={!!busy} onClick={() => void teach(guesses.text, fix)}><Check aria-hidden className="size-4" />Retenir ce sens</button></div>
          </div>
        )}
      </section>

      <section className="card p-5" aria-labelledby="entrainer">
        <h2 id="entrainer" className="text-xl font-bold">Entraîner l&apos;IA</h2>
        <p className="mt-1">L&apos;IA repart de ses phrases de base{lessons.length > 1 ? ` et des ${lessons.length} phrases de l'agence` : lessons.length ? " et de la phrase de l'agence" : ""}. Le calcul se fait sur ce serveur et le conseiller reste ouvert pendant ce temps.</p>
        {pending > 0 && <p className="mt-2 font-semibold text-wait">{pending} phrase{pending > 1 ? "s" : ""} en attente d&apos;entraînement.</p>}
        <button type="button" className="btn btn-primary mt-4" disabled={!!busy} onClick={() => void train()}><GraduationCap aria-hidden className="size-4.5" />{busy === "train" ? "Entraînement en cours…" : "Lancer l'entraînement"}</button>
        {note && <div className="mt-4"><Notice tone={note.tone} role={note.tone === "error" ? "alert" : "status"}>{note.text}</Notice></div>}
      </section>

      <section className="card p-5 xl:col-span-2" aria-labelledby="doutes">
        <h2 id="doutes" className="text-xl font-bold">Phrases mal comprises</h2>
        <p className="mt-1 text-muted">Demandes récentes où l&apos;IA a hésité. Les numéros et les codes sont masqués, et rien ne relie une phrase à un client.</p>
        {!doubts.length && <p className="mt-4">Aucune phrase en doute pour l&apos;instant.</p>}
        <ul className="mt-2 divide-y divide-line">
          {doubts.map((d) => (
            <li key={d.text} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3">
              <div className="min-w-0 flex-1 basis-72"><p className="break-words font-semibold">« {d.text} »</p><p className="text-[15px] text-muted">Compris : {LABEL_NAMES[d.heard]}, {percent(d.p)}{d.times > 1 && `, ${d.times} fois`}</p></div>
              <Choice id={`d-${d.text}`} label={`Bon sens de « ${d.text} »`} value={picked[d.text] ?? d.heard} onChange={(l) => setPicked({ ...picked, [d.text]: l })} />
              <button type="button" className="btn btn-line" disabled={!!busy} onClick={() => void teach(d.text, picked[d.text] ?? d.heard)}><Check aria-hidden className="size-4" />Retenir</button>
              <button type="button" className="btn btn-quiet" disabled={!!busy} aria-label={`Écarter « ${d.text} »`} onClick={() => void teach(d.text, null)}><X aria-hidden className="size-4" />Écarter</button>
            </li>
          ))}
        </ul>
      </section>

      {lessons.length > 0 && (
        <section className="card p-5 xl:col-span-2" aria-labelledby="lecons">
          <h2 id="lecons" className="text-xl font-bold">Phrases apprises de l&apos;agence</h2>
          <ul className="mt-2 divide-y divide-line">
            {lessons.map((l) => (
              <li key={l.id} className="flex items-center gap-4 py-2.5"><div className="min-w-0 flex-1"><p className="break-words">« {l.text} »</p><p className="text-[15px] text-muted">{LABEL_NAMES[l.label]}</p></div>
                <button type="button" className="btn btn-quiet" disabled={!!busy} aria-label={`Oublier « ${l.text} »`} onClick={() => void call(l.id, { type: "forget", id: l.id })}><Trash2 aria-hidden className="size-4" /></button></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
