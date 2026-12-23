import type { Role, Staff } from "../auth/staff";
import { liveOrigin } from "../config";
import { hashPassword, newPassword } from "../crypto";
import { asSystem, withActor } from "../db";
import { AppError } from "../errors";
import { audit } from "../security/audit";
import { listDocuments, saveDocument, setDocumentStatus, type DocumentInput } from "../rag/documents";

const actorOf = (s: Staff) => ({ kind: "staff", userId: s.id, role: s.role, pointId: s.pointId, companyId: s.companyId }) as const;
const trace = (s: Staff, action: string, entity: string, entityId: string, metadata: Record<string, string | number | boolean | string[]> = {}) =>
  asSystem((tx) => audit(tx, { actorType: "staff", actorId: s.id, action, entity, entityId, metadata }));

export interface UserRow { id: string; email: string; fullName: string; role: string; pointName: string | null; isActive: boolean }
export const listUsers = (s: Staff) => withActor(actorOf(s), (tx) => tx.query<UserRow>(
  `select u.id, u.email, u.full_name as "fullName", u.role, p.name as "pointName", u.is_active as "isActive"
   from users u left join service_points p on p.id=u.service_point_id order by u.role desc, u.email`));

export interface AuditRow { id: number; at: Date; actorType: string; actorName: string | null; action: string; success: boolean; pointName: string | null; metadata: Record<string, unknown> }
export const listAudit = (s: Staff, limit = 150) => withActor(actorOf(s), (tx) => tx.query<AuditRow>(
  `select a.id::int as id, a.at, a.actor_type as "actorType", u.full_name as "actorName", a.action, a.success, p.name as "pointName", a.metadata
   from audit_logs a left join users u on u.id=a.actor_id left join service_points p on p.id=a.service_point_id order by a.at desc limit $1::int`, [limit]));

export const adminDocuments = (s: Staff) => withActor(actorOf(s), (tx) => listDocuments(tx));

export async function adminSaveDocument(s: Staff, input: DocumentInput, id: string | null, origin: string) {
  const out = await withActor(actorOf(s), (tx) => saveDocument(tx, input, id ?? undefined, origin));
  await trace(s, id ? "document.update" : "document.create", "knowledge_document", out.id, { flags: out.flags });
  return out;
}
export async function adminSetDocumentStatus(s: Staff, id: string, status: "draft" | "validated" | "archived") {
  await withActor(actorOf(s), (tx) => setDocumentStatus(tx, id, status, s.id));
  await trace(s, `document.${status}`, "knowledge_document", id);
}

// Comptes : la table users n'est pas modifiable par le rôle applicatif, d'où l'acteur système après contrôle du rôle.
const adminOnly = (s: Staff) => { if (s.role !== "admin") throw new AppError("forbidden", "Réservé à l'administration."); };

/** Crée un compte et renvoie son mot de passe initial, affiché une seule fois. */
export async function createUser(s: Staff, u: { fullName: string; email: string; role: Role; pointId: string | null }): Promise<string> {
  adminOnly(s);
  const password = newPassword(), hash = await hashPassword(password);
  const id = await asSystem(async (tx) => {
    if ((await tx.query("select 1 from users where email=$1", [u.email])).length) throw new AppError("conflict", "Cette adresse a déjà un compte.");
    if (u.pointId && !(await tx.query("select 1 from service_points where id=$1", [u.pointId])).length) throw new AppError("bad_request", "Ce point de service n'existe pas.");
    return (await tx.query<{ id: string }>("insert into users (email,full_name,password_hash,role,service_point_id,data_origin,company_id) values ($1,$2,$3,$4,$5,$6,$7) returning id",
      [u.email, u.fullName, hash, u.role, u.pointId, liveOrigin, s.companyId]))[0]!.id;
  });
  await trace(s, "user.create", "user", id, { role: u.role });
  return password;
}
export async function resetPassword(s: Staff, id: string): Promise<string> {
  adminOnly(s);
  const password = newPassword(), hash = await hashPassword(password);
  await asSystem(async (tx) => {
    const done = await tx.query("update users set password_hash=$2, failed_attempts=0, locked_until=null where id=$1 and company_id=$3 returning id", [id, hash, s.companyId]);
    if (!done.length) throw new AppError("not_found", "Compte introuvable.");
    if (id !== s.id) await tx.query("delete from staff_sessions where user_id=$1", [id]);
  });
  await trace(s, "user.reset", "user", id);
  return password;
}
export async function setUserActive(s: Staff, id: string, active: boolean) {
  adminOnly(s);
  if (id === s.id) throw new AppError("conflict", "Vous ne pouvez pas désactiver votre propre compte.");
  await asSystem(async (tx) => {
    const done = await tx.query("update users set is_active=$2 where id=$1 and company_id=$3 returning id", [id, active, s.companyId]);
    if (!done.length) throw new AppError("not_found", "Compte introuvable.");
    if (!active) await tx.query("delete from staff_sessions where user_id=$1", [id]);
  });
  await trace(s, active ? "user.enable" : "user.disable", "user", id);
}
