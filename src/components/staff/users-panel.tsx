"use client";
import { UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, Field, Notice } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { ROLE } from "@/lib/labels";
import type { UserRow } from "@/server/admin/service";

type Role = keyof typeof ROLE;
const EMPTY = { fullName: "", email: "", role: "agent" as Role, pointId: "" };

export function UsersPanel({ users, points, me }: { users: UserRow[]; points: { id: string; name: string }[]; me: string }) {
  const router = useRouter();
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const [busy, setBusy] = useState(false);
  const [access, setAccess] = useState<{ who: string; password: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const send = async (command: object, who: string) => {
    setBusy(true);
    setError(null);
    setAccess(null);
    try {
      const { password } = await api<{ password: string | null }>("/api/admin/users", command);
      if (password) setAccess({ who, password });
      setForm(null);
      router.refresh();
    } catch (e) { setError(messageOf(e)); }
    setBusy(false);
  };
  return (
    <section className="card p-5 xl:col-span-2" aria-labelledby="comptes">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="comptes" className="text-xl font-bold">Utilisateurs</h2>
        {!form && <button type="button" className="btn btn-primary" onClick={() => { setForm(EMPTY); setAccess(null); }}><UserPlus aria-hidden className="size-4" />Ajouter un utilisateur</button>}
      </div>
      {access && (
        <div className="mt-3"><Notice tone="ok" role="status">Mot de passe de <strong>{access.who}</strong> : <code className="font-bold" data-testid="new-password">{access.password}</code><br />Notez-le maintenant, il ne sera plus affiché.</Notice></div>
      )}
      {error && <div className="mt-3"><Notice tone="error" role="alert">{error}</Notice></div>}
      {form && (
        <form className="mt-4 grid gap-4 border-y border-line py-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void send({ type: "create", ...form, pointId: form.role === "admin" ? null : form.pointId || null }, form.fullName); }}>
          <Field label="Nom complet" htmlFor="u-name"><input id="u-name" required minLength={3} maxLength={120} className="field" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
          <Field label="Adresse e-mail" htmlFor="u-mail"><input id="u-mail" type="email" required maxLength={200} autoComplete="off" className="field" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Rôle" htmlFor="u-role"><select id="u-role" className="field" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>{(["agent", "supervisor", "admin"] as const).map((k) => <option key={k} value={k}>{ROLE[k]}</option>)}</select></Field>
          {form.role !== "admin" && <Field label="Point de service" htmlFor="u-point"><select id="u-point" required className="field" value={form.pointId} onChange={(e) => setForm({ ...form, pointId: e.target.value })}><option value="">Choisir…</option>{points.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
          <div className="flex gap-2 sm:col-span-2"><button className="btn btn-primary" disabled={busy}>Créer le compte</button><button type="button" className="btn btn-line" disabled={busy} onClick={() => setForm(null)}>Annuler</button></div>
        </form>
      )}
      <ul className="mt-3 divide-y divide-line">
        {users.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
            <div className="min-w-0 flex-1 basis-64">
              <p className="flex flex-wrap items-center gap-2 font-semibold">{u.fullName}{!u.isActive && <Badge tone="off">Désactivé</Badge>}</p>
              <p className="break-words text-[15px] text-muted">{u.email}</p>
              <p className="text-[15px] text-muted">{ROLE[u.role as Role]}, {u.pointName ?? "tous les points"}</p>
            </div>
            <button type="button" className="btn btn-line" disabled={busy} onClick={() => void send({ type: "reset", id: u.id }, u.fullName)}>Nouveau mot de passe</button>
            {u.id !== me && <button type="button" className="btn btn-line" disabled={busy} onClick={() => void send({ type: "active", id: u.id, active: !u.isActive }, u.fullName)}>{u.isActive ? "Désactiver" : "Réactiver"}</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}
