"use client";
import { CheckCircle2, PhoneCall } from "lucide-react";
import { useState } from "react";
import { api, messageOf } from "@/lib/api";
import { Field, Notice } from "./ui";

/** Le chat n'a pas trouvé : le client laisse son nom et son numéro, avec son accord, pour être rappelé. */
export function CallbackForm({ slug, company, question }: { slug: string; company: string; question: string }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", consent: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <p role="status" className="mt-3 flex items-start gap-2 text-[15px] sm:pl-11">
        <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-done" />Merci. {company} vous rappellera au {form.phone}.
      </p>
    );
  }
  if (!open) {
    return (
      <div className="mt-3 sm:pl-11">
        <button type="button" onClick={() => setOpen(true)} className="btn rounded-full border border-line-strong/40 bg-surface px-4 text-[15px] hover:bg-canvas">
          <PhoneCall aria-hidden className="size-4" />Être rappelé par {company}
        </button>
      </div>
    );
  }
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/c/${slug}/rappel`, { name: form.name, phone: form.phone, question, consent: form.consent });
      setSent(true);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form aria-label={`Être rappelé par ${company}`} onSubmit={(e) => { e.preventDefault(); void submit(); }} className="mt-3 space-y-3 rounded-3xl border border-line bg-canvas p-4 sm:ml-11">
      <Field label="Votre nom" htmlFor="rappel-nom">
        <input id="rappel-nom" className="field" required autoComplete="name" minLength={2} maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </Field>
      <Field label="Votre numéro de téléphone" htmlFor="rappel-tel">
        <input id="rappel-tel" className="field" type="tel" required autoComplete="tel" minLength={6} maxLength={20} inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
      </Field>
      <label className="flex items-start gap-2 text-[15px]">
        <input type="checkbox" required className="mt-1 size-4 accent-[var(--color-brand)]" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} />
        <span>J&apos;accepte que {company} me rappelle à ce numéro. Il est effacé après 30 jours.</span>
      </label>
      {error && <Notice tone="error" role="alert">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary rounded-full px-5" disabled={busy}>{busy ? "Envoi…" : "Envoyer ma demande"}</button>
        <button type="button" className="btn rounded-full px-4 hover:bg-surface" onClick={() => setOpen(false)}>Annuler</button>
      </div>
    </form>
  );
}
