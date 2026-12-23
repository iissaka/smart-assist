"use client";
import { CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { api, messageOf } from "@/lib/api";
import { Field, Notice } from "./ui";

/** Demande d'un chat : l'équipe Smart Assist rappelle l'entreprise et l'installe pour elle. */
export function RequestForm() {
  const [form, setForm] = useState({ company: "", fullName: "", contact: "", message: "" });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = (key: keyof typeof form) => ({ className: "field", value: form[key], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [key]: e.target.value }) });
  const submit = async () => {
    setBusy(true);
    setError(null);
    try { await api("/api/demande", form); setSent(true); } catch (e) { setError(messageOf(e)); }
    setBusy(false);
  };
  if (sent) {
    return (
      <div role="status" className="mt-6 rounded-3xl border border-line bg-canvas p-6 text-center">
        <CheckCircle2 aria-hidden className="mx-auto size-10 text-done" />
        <p className="mt-3 text-xl font-bold">Merci, votre demande est envoyée.</p>
        <p className="mt-1 text-muted">Nous vous recontactons pour récupérer vos documents et installer votre chat.</p>
      </div>
    );
  }
  return (
    <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <Field label="Nom de l'entreprise" htmlFor="entreprise"><input id="entreprise" required autoComplete="organization" minLength={2} maxLength={60} {...field("company")} /></Field>
      <Field label="Votre nom" htmlFor="nom"><input id="nom" required autoComplete="name" minLength={2} maxLength={120} {...field("fullName")} /></Field>
      <Field label="Téléphone ou e-mail" hint="Pour vous rappeler. Rien d'autre." htmlFor="contact"><input id="contact" required minLength={4} maxLength={200} aria-describedby="contact-hint" {...field("contact")} /></Field>
      <Field label="Votre activité (facultatif)" htmlFor="message"><textarea id="message" rows={3} maxLength={1000} placeholder="Ex. : pharmacie à Niamey, les clients demandent surtout les horaires et les prix." {...field("message")} /></Field>
      {error && <Notice tone="error" role="alert">{error}</Notice>}
      <button className="btn btn-primary min-h-12 w-full rounded-full text-lg" disabled={busy}>{busy ? "Envoi…" : "Demander mon chat"}</button>
    </form>
  );
}
