"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, Notice } from "@/components/ui";
import { api, messageOf } from "@/lib/api";

const SERVICES = [["sim_identification", "Identification SIM"], ["airtel_money", "Airtel Money"], ["bundles_recharge", "Forfaits et recharges"], ["esim", "eSIM"], ["connectivity", "Réseau et Internet"], ["products_info", "Produits et services"], ["other", "Autre demande"]] as const;

export function WalkInForm() {
  const router = useRouter();
  const [service, setService] = useState<string>("sim_identification");
  const [summary, setSummary] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form className="mt-3 space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      setError(null);
      try {
        const { id } = await api<{ id: string }>("/api/staff/cases", { service, summary });
        router.push(`/agent/dossiers/${id}`);
      } catch (err) { setError(messageOf(err)); setBusy(false); }
    }}>
      <Field label="Motif" htmlFor="motif"><select id="motif" className="field" value={service} onChange={(e) => setService(e.target.value)}>{SERVICES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
      <Field label="Demande en une phrase" hint="Sans nom, numéro de téléphone ni numéro de pièce." htmlFor="demande"><textarea id="demande" required minLength={3} maxLength={600} rows={3} className="field" value={summary} onChange={(e) => setSummary(e.target.value)} /></Field>
      {error && <Notice tone="error" role="alert">{error}</Notice>}
      <button className="btn btn-soft" disabled={busy}>Enregistrer la visite</button>
    </form>
  );
}
