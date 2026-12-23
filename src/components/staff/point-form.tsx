"use client";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, Notice } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { WEEKDAYS } from "@/lib/labels";
import type { PointInput, PointView } from "@/server/locations/service";

const SERVICES = [["sim_identification", "Identification SIM"], ["airtel_money", "Airtel Money"], ["bundles_recharge", "Forfaits et recharges"], ["esim", "eSIM"], ["connectivity", "Réseau et Internet"], ["products_info", "Produits et services"], ["other", "Autre demande"]] as const;

export function PointForm({ point }: { point: PointView | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [v, setV] = useState(() => ({
    code: point?.code ?? "", name: point?.name ?? "", kind: point?.kind ?? "point_agree", capabilitiesConfirmed: point?.capabilitiesConfirmed ?? false,
    city: point?.city ?? "", district: point?.district ?? "", address: point?.address ?? "", lat: point ? String(point.lat) : "", lng: point ? String(point.lng) : "", phone: point?.phone ?? "",
    hoursStatus: (!point || point.hours.reliability === "unknown" ? "unknown" : point.hours.reliability === "unverified" ? "unverified" : "verified") as PointInput["hoursStatus"],
    hoursVerifiedAt: point?.hours.verifiedAt ?? "", hoursSource: point?.hoursSource ?? "", usualCloses: point?.usualCloses ?? "", isActive: point?.isActive ?? true, isPublic: point ? !point.isFictional : false, services: point?.services ?? [], ranges: point?.ranges ?? [], exceptions: point?.exceptions ?? [],
  }));
  const set = <K extends keyof typeof v>(k: K, x: (typeof v)[K]) => setV((o) => ({ ...o, [k]: x }));
  const text = (k: "code" | "name" | "city" | "district" | "address" | "phone" | "hoursSource" | "lat" | "lng", label: string, required = false, hint?: string) => (
    <Field label={label} htmlFor={k} {...(hint ? { hint } : {})}><input id={k} required={required} className="field" value={v[k]} onChange={(e) => set(k, e.target.value)} {...(k === "lat" || k === "lng" ? { inputMode: "decimal" as const } : {})} /></Field>
  );
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const [lat, lng] = [v.lat, v.lng].map((x) => Number(x.replace(",", ".")));
    if (!v.lat || !v.lng || !Number.isFinite(lat) || !Number.isFinite(lng)) return setError("Les coordonnées doivent être des nombres, par exemple 13.5127.");
    setBusy(true);
    setError(null);
    try {
      await api("/api/admin/points", { ...v, id: point?.id ?? null, lat, lng, phone: v.phone || null, hoursSource: v.hoursSource || null, usualCloses: (v.hoursStatus === "unknown" && v.usualCloses) || null, hoursVerifiedAt: v.hoursStatus === "verified" ? v.hoursVerifiedAt || null : null });
      router.push("/admin/points");
      router.refresh();
    } catch (err) { setError(messageOf(err)); setBusy(false); }
  };
  const time = (label: string, value: string, onChange: (x: string) => void) => <input type="time" required aria-label={label} className="field w-32" value={value} onChange={(e) => onChange(e.target.value)} />;

  return (
    <form onSubmit={save} className="max-w-4xl space-y-6">
      <section className="card grid gap-4 p-5 sm:grid-cols-2">
        <h2 className="text-xl font-bold sm:col-span-2">Identité et adresse</h2>
        {text("name", "Nom", true)}{text("code", "Code interne", true, "Lettres majuscules, chiffres et tirets")}
        <Field label="Type" htmlFor="kind"><select id="kind" className="field" value={v.kind} onChange={(e) => set("kind", e.target.value as typeof v.kind)}><option value="agence">Agence</option><option value="point_agree">Point agréé</option><option value="revendeur">Revendeur</option></select></Field>
        {text("phone", "Téléphone")}{text("city", "Ville", true)}{text("district", "Quartier")}
        <div className="sm:col-span-2">{text("address", "Adresse")}</div>
        {text("lat", "Latitude", true)}{text("lng", "Longitude", true)}
        <label className="flex min-h-11 items-start gap-3"><input type="checkbox" className="mt-0.5 size-5 accent-brand" checked={v.capabilitiesConfirmed} onChange={(e) => set("capabilitiesConfirmed", e.target.checked)} /><span>Capacités confirmées<span className="block text-sm text-muted">Nécessaire pour recevoir des dossiers. Un revendeur n&apos;en reçoit jamais.</span></span></label>
        <label className="flex min-h-11 items-start gap-3"><input type="checkbox" className="mt-0.5 size-5 accent-brand" checked={v.isActive} onChange={(e) => set("isActive", e.target.checked)} /><span>Visible par les clients</span></label>
        <label className="flex min-h-11 items-start gap-3 sm:col-span-2"><input type="checkbox" className="mt-0.5 size-5 accent-brand" checked={v.isPublic} onChange={(e) => set("isPublic", e.target.checked)} /><span>Point réel, repris d&apos;une source publique<span className="block text-sm text-muted">Citez la source plus bas, avec l&apos;adresse de la page. En démonstration, ce point s&apos;affiche sans recevoir de dossier.</span></span></label>
      </section>

      <fieldset className="card p-5"><legend className="float-left mb-2 w-full text-xl font-bold">Services disponibles</legend>
        <div className="clear-both grid gap-x-4 sm:grid-cols-2">{SERVICES.map(([code, label]) => <label key={code} className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 accent-brand" checked={v.services.includes(code)} onChange={(e) => set("services", e.target.checked ? [...v.services, code] : v.services.filter((s) => s !== code))} />{label}</label>)}</div>
      </fieldset>

      <section className="card space-y-4 p-5">
        <h2 className="text-xl font-bold">Horaires habituels</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Fiabilité" htmlFor="statut-horaires"><select id="statut-horaires" className="field" value={v.hoursStatus} onChange={(e) => set("hoursStatus", e.target.value as typeof v.hoursStatus)}><option value="verified">Vérifiés</option><option value="unverified">Non vérifiés</option><option value="unknown">Inconnus</option></select></Field>
          {v.hoursStatus === "verified" && <Field label="Date de vérification" htmlFor="verif"><input id="verif" type="date" required className="field" value={v.hoursVerifiedAt} onChange={(e) => set("hoursVerifiedAt", e.target.value)} /></Field>}
          {v.hoursStatus === "unknown" && <Field label="Fermeture habituelle" htmlFor="fermeture" hint="Affichée au client en attendant les horaires complets."><input id="fermeture" type="time" className="field" value={v.usualCloses} onChange={(e) => set("usualCloses", e.target.value)} /></Field>}
          <div className="sm:col-span-2">{text("hoursSource", "Source des informations")}</div>
        </div>
        <ul className="space-y-2">
          {v.ranges.map((r, i) => {
            const edit = (x: Partial<typeof r>) => set("ranges", v.ranges.map((y, j) => (j === i ? { ...y, ...x } : y)));
            return <li key={i} className="flex flex-wrap items-center gap-2">
              <select aria-label="Jour" className="field w-36 capitalize" value={r.weekday} onChange={(e) => edit({ weekday: Number(e.target.value) })}>{WEEKDAYS.map((d, n) => <option key={d.fr} value={n + 1}>{d.fr}</option>)}</select>
              {time("Ouverture", r.opens, (opens) => edit({ opens }))}<span>à</span>{time("Fermeture", r.closes, (closes) => edit({ closes }))}
              <button type="button" className="btn btn-quiet" aria-label={`Supprimer la plage du ${WEEKDAYS[r.weekday - 1]!.fr}`} onClick={() => set("ranges", v.ranges.filter((_, j) => j !== i))}><Trash2 aria-hidden className="size-4" /></button>
            </li>;
          })}
        </ul>
        <button type="button" className="btn btn-line" onClick={() => set("ranges", [...v.ranges, { weekday: Math.min(7, (v.ranges.at(-1)?.weekday ?? 0) + 1), opens: "08:00", closes: "18:00" }])}><Plus aria-hidden className="size-4" />Ajouter une plage</button>
      </section>

      <section className="card space-y-4 p-5">
        <div><h2 className="text-xl font-bold">Fermetures et horaires exceptionnels</h2><p className="text-[15px] text-muted">Une fermeture non confirmée est annoncée au client comme incertaine.</p></div>
        <ul className="space-y-3">
          {v.exceptions.map((x, i) => {
            const edit = (y: Partial<typeof x>) => set("exceptions", v.exceptions.map((z, j) => (j === i ? { ...z, ...y } : z)));
            return <li key={i} className="flex flex-wrap items-center gap-2">
              <input type="date" required aria-label="Date" className="field w-44" value={x.date} onChange={(e) => edit({ date: e.target.value })} />
              <select aria-label="Type d'exception" className="field w-44" value={x.isClosed ? "closed" : "special"} onChange={(e) => edit(e.target.value === "closed" ? { isClosed: true, opens: null, closes: null } : { isClosed: false, opens: "08:00", closes: "12:00" })}><option value="closed">Fermé</option><option value="special">Horaire spécial</option></select>
              {!x.isClosed && <>{time("Ouverture", x.opens ?? "", (opens) => edit({ opens }))}{time("Fermeture", x.closes ?? "", (closes) => edit({ closes }))}</>}
              <input aria-label="Raison" placeholder="Raison" maxLength={120} className="field min-w-0 flex-1 basis-40" value={x.reason} onChange={(e) => edit({ reason: e.target.value })} />
              <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-brand" checked={x.isConfirmed} onChange={(e) => edit({ isConfirmed: e.target.checked })} />Confirmé</label>
              <button type="button" className="btn btn-quiet" aria-label="Supprimer cette exception" onClick={() => set("exceptions", v.exceptions.filter((_, j) => j !== i))}><Trash2 aria-hidden className="size-4" /></button>
            </li>;
          })}
        </ul>
        <button type="button" className="btn btn-line" onClick={() => set("exceptions", [...v.exceptions, { date: "", isClosed: true, opens: null, closes: null, reason: "", isConfirmed: false }])}><Plus aria-hidden className="size-4" />Ajouter une date</button>
      </section>
      {error && <Notice tone="error" role="alert">{error}</Notice>}
      <button className="btn btn-primary" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer le point de service"}</button>
    </form>
  );
}
