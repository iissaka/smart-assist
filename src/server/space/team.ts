import type { Staff } from "../auth/staff";
import { AIRTEL } from "../companies/service";
import { liveOrigin } from "../config";
import { hashPassword, newPassword } from "../crypto";
import { asSystem } from "../db";
import { AppError } from "../errors";
import { audit } from "../security/audit";

/**
 * Comptes de l'espace d'une entreprise. Le gérant gère ceux de son entreprise ;
 * l'administration générale aussi, pour l'entreprise que `managerFor` a choisie.
 */
function teamCompany(s: Staff): string {
  if (s.platform) {
    if (s.companyId === AIRTEL) throw new AppError("bad_request", "Les comptes Airtel se gèrent dans Administration → Paramètres.");
    return s.companyId;
  }
  if (s.role !== "owner") throw new AppError("forbidden", "Réservé au gérant de l'entreprise.");
  return s.companyId;
}

export type TeamRole = "owner" | "member";
export interface TeamMember { id: string; fullName: string; email: string; role: TeamRole; active: boolean; lastLogin: Date | null }

export async function teamOf(s: Staff): Promise<TeamMember[]> {
  const id = teamCompany(s);
  return asSystem((tx) => tx.query<TeamMember>(`select u.id, u.full_name as "fullName", u.email, u.role, u.is_active as active,
      (select max(a.at) from audit_logs a where a.actor_id=u.id and a.action='auth.login' and a.success) as "lastLogin"
    from users u where u.company_id=$1 and u.role::text in ('owner','member') order by u.role::text = 'owner' desc, u.full_name`, [id]));
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const trace = (s: Staff, action: string, userId: string, metadata: Record<string, string> = {}) =>
  asSystem((tx) => audit(tx, { actorType: "staff", actorId: s.id, action, entity: "user", entityId: userId, metadata }));

/** Crée un compte et renvoie son mot de passe, affiché une seule fois. */
export async function addMember(s: Staff, v: { fullName: string; email: string; role: TeamRole }): Promise<string> {
  const id = teamCompany(s);
  const email = v.email.trim().toLowerCase(), fullName = v.fullName.trim();
  if (!EMAIL.test(email) || email.length > 160) throw new AppError("bad_request", "Adresse e-mail invalide.");
  if (fullName.length < 2 || fullName.length > 120) throw new AppError("bad_request", "Indiquez le nom de la personne.");
  if (v.role !== "owner" && v.role !== "member") throw new AppError("bad_request", "Rôle inconnu.");
  const password = newPassword(), hash = await hashPassword(password);
  const userId = await asSystem(async (tx) => {
    if ((await tx.query("select 1 from users where email=$1", [email])).length) throw new AppError("conflict", "Cette adresse a déjà un compte.");
    return (await tx.query<{ id: string }>("insert into users (email, full_name, password_hash, role, data_origin, company_id) values ($1,$2,$3,$4,$5,$6) returning id",
      [email, fullName, hash, v.role, liveOrigin, id]))[0]!.id;
  });
  await trace(s, "user.create", userId, { role: v.role });
  return password;
}

export async function resetMember(s: Staff, userId: string): Promise<string> {
  const id = teamCompany(s);
  const password = newPassword(), hash = await hashPassword(password);
  await asSystem(async (tx) => {
    const done = /^[0-9a-f-]{36}$/.test(userId) ? await tx.query("update users set password_hash=$2, failed_attempts=0, locked_until=null where id=$1 and company_id=$3 and role::text in ('owner','member') returning id", [userId, hash, id]) : [];
    if (!done.length) throw new AppError("not_found", "Compte introuvable.");
    if (userId !== s.id) await tx.query("delete from staff_sessions where user_id=$1", [userId]);
  });
  await trace(s, "user.reset", userId);
  return password;
}

export async function setMemberActive(s: Staff, userId: string, active: boolean) {
  const id = teamCompany(s);
  if (userId === s.id) throw new AppError("conflict", "Vous ne pouvez pas désactiver votre propre compte.");
  await asSystem(async (tx) => {
    const done = /^[0-9a-f-]{36}$/.test(userId) ? await tx.query("update users set is_active=$2 where id=$1 and company_id=$3 and role::text in ('owner','member') returning id", [userId, active, id]) : [];
    if (!done.length) throw new AppError("not_found", "Compte introuvable.");
    if (!active) await tx.query("delete from staff_sessions where user_id=$1", [userId]);
  });
  await trace(s, active ? "user.enable" : "user.disable", userId);
}
