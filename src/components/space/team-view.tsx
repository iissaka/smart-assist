"use client";
import { Copy, KeyRound, Power, UserPlus } from "lucide-react";
import { useState } from "react";
import { dateTime } from "@/lib/format";
import type { TeamMember } from "@/server/space/team";
import { Note, useAct } from "./use-act";

/**
 * Comptes de l'espace d'une entreprise. Sert au gérant (/espace/equipe) et à l'administration générale
 * (onglet « Accès » du réglage du chat) : seuls l'adresse d'envoi et le nom des commandes changent.
 */
export function TeamView({ team, me, slug, loginUrl }: { team: TeamMember[]; me: string | null; /** absent : espace du gérant ; présent : plateforme */ slug?: string; loginUrl: string }) {
  const { busy, note, setNote, act } = useAct(slug ? "/api/plateforme" : "/api/espace");
  const [form, setForm] = useState({ fullName: "", email: "", role: (slug && !team.some((t) => t.role === "owner") ? "owner" : "member") as "owner" | "member" });
  const [secret, setSecret] = useState<{ email: string; password: string } | null>(null);
  const cmd = (type: string, rest: object) => (slug ? { type: `team-${type}`, slug, ...rest } : { type: `member-${type}`, ...rest });

  const add = async () => {
    const r = await act<{ password: string }>("add", cmd("add", form), () => null);
    if (r) { setSecret({ email: form.email.trim().toLowerCase(), password: r.password }); setForm({ ...form, fullName: "", email: "" }); }
  };
  const reset = async (m: TeamMember) => {
    const r = await act<{ password: string }>(m.id, cmd("reset", { id: m.id }), () => null);
    if (r) setSecret({ email: m.email, password: r.password });
  };

  return (
    <div className="row g-4">
      <div className="col-xl-7 min-w-0">
        <Note note={note} />
        {secret && (
          <div role="status" className="alert alert-warning" data-testid="new-password">
            <div className="fw-semibold mb-1">Mot de passe de {secret.email}</div>
            <div className="d-flex flex-wrap align-items-center gap-2">
              <code className="fs-5 user-select-all">{secret.password}</code>
              <button type="button" className="btn btn-white btn-sm" onClick={() => void navigator.clipboard?.writeText(`${loginUrl}\n${secret.email}\n${secret.password}`).then(() => setNote({ ok: true, text: "Accès copiés." }), () => {})}><Copy aria-hidden size={15} />Copier les accès</button>
            </div>
            <div className="small mt-2">Affiché une seule fois. Transmettez-le à la personne avec l&apos;adresse {loginUrl}.</div>
          </div>
        )}
        <div className="card">
          <div className="card-header"><h2 className="h6 mb-0">Comptes</h2></div>
          {team.length ? (
            <ul className="list-group list-group-flush">
              {team.map((m) => (
                <li key={m.id} data-testid="member" className="list-group-item d-flex flex-wrap align-items-center gap-3 py-3">
                  <span aria-hidden className="avatar">{m.fullName.charAt(0).toUpperCase()}</span>
                  <div className="min-w-0 me-auto">
                    <div className="fw-semibold">{m.fullName} <span className={`badge rounded-pill ms-1 ${m.role === "owner" ? "text-bg-primary" : "bg-secondary-subtle text-secondary-emphasis"}`}>{m.role === "owner" ? "Gérant" : "Employé"}</span>{!m.active && <span className="badge rounded-pill text-bg-danger ms-1">Désactivé</span>}</div>
                    <div className="small text-body-secondary text-truncate">{m.email} · {m.lastLogin ? `connecté le ${dateTime(m.lastLogin)}` : "jamais connecté"}</div>
                  </div>
                  {m.id !== me && (
                    <div className="d-flex gap-2">
                      <button type="button" className="btn btn-white btn-sm" disabled={!!busy} onClick={() => void reset(m)} aria-label={`Nouveau mot de passe pour ${m.fullName}`}><KeyRound aria-hidden size={15} /><span className="d-none d-sm-inline">Nouveau mot de passe</span></button>
                      <button type="button" className="btn btn-white btn-sm" disabled={!!busy} aria-label={`${m.active ? "Désactiver" : "Réactiver"} ${m.fullName}`}
                        onClick={() => void act(m.id, cmd("active", { id: m.id, active: !m.active }), () => `${m.fullName} ${m.active ? "ne peut plus se connecter" : "peut de nouveau se connecter"}.`)}>
                        <Power aria-hidden size={15} /><span className="d-none d-sm-inline">{m.active ? "Désactiver" : "Réactiver"}</span>
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : <div className="card-body text-body-secondary">Aucun compte. Créez celui du gérant : il pourra ensuite ajouter ses employés.</div>}
        </div>
      </div>
      <div className="col-xl-5 min-w-0">
        <form className="card" onSubmit={(e) => { e.preventDefault(); void add(); }}>
          <div className="card-header"><h2 className="h6 mb-0">Ajouter un compte</h2></div>
          <div className="card-body d-flex flex-column gap-3">
            <div><label htmlFor="t-name" className="form-label">Nom complet</label><input id="t-name" className="form-control" required minLength={2} maxLength={120} autoComplete="off" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
            <div><label htmlFor="t-mail" className="form-label">Adresse e-mail</label><input id="t-mail" type="email" className="form-control" required maxLength={160} autoComplete="off" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <fieldset>
              <legend className="form-label fs-6">Rôle</legend>
              {([["owner", "Gérant", "Tout l'espace, y compris les comptes et le journal."], ["member", "Employé", "Tableau de bord, conversations, questions et rappels."]] as const).map(([v, label, hint]) => (
                <div key={v} className="form-check">
                  <input className="form-check-input" type="radio" name="t-role" id={`t-${v}`} checked={form.role === v} onChange={() => setForm({ ...form, role: v })} />
                  <label className="form-check-label" htmlFor={`t-${v}`}><span className="fw-semibold">{label}</span><span className="d-block small text-body-secondary">{hint}</span></label>
                </div>
              ))}
            </fieldset>
            <button className="btn btn-primary align-self-start" disabled={!!busy}><UserPlus aria-hidden size={17} />Créer le compte</button>
            <p className="small text-body-secondary mb-0">Un mot de passe est créé au hasard et affiché une seule fois.</p>
          </div>
        </form>
      </div>
    </div>
  );
}
