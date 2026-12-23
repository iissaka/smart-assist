import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { hashPassword, randomToken, sha256, verifyPassword } from "../crypto";
import { asSystem } from "../db";
import { AppError } from "../errors";
import { audit } from "../security/audit";
import { cookieSecure } from "./cookie";

export type Role = "agent" | "supervisor" | "admin" | "owner" | "member" | "member";
/** `platform` : l'administration générale, qui installe et règle le chat de chaque entreprise. */
export interface Staff { id: string; email: string; fullName: string; role: Role; pointId: string | null; pointName: string | null; companyId: string; platform: boolean }

/** Comptes d'une entreprise : le gérant (tout l'espace) et ses employés. */
export const COMPANY_ROLES: Role[] = ["owner", "member"];
/** Écran d'arrivée : la console de la plateforme, l'espace de l'entreprise, ou le guichet des agences. */
export const homeOf = (s: Pick<Staff, "platform" | "role">) => (s.platform ? "/plateforme" : COMPANY_ROLES.includes(s.role) ? "/espace" : "/agent");
const DESK: Role[] = ["agent", "supervisor", "admin"];
// Un chat suspendu ferme aussi l'espace de son entreprise.
const OPEN = "(c.is_active or u.role::text not in ('owner', 'member'))";

const COOKIE = "asa_staff";
const SESSION_HOURS = 8;
const MAX_FAILURES = 5;
let decoy: Promise<string> | null = null;

/** Vérifie les identifiants et ouvre une session. Message unique quel que soit le motif d'échec. */
export async function authenticate(email: string, password: string): Promise<{ token: string; staff: Staff }> {
  const [user] = await asSystem((tx) => tx.query<Staff & { hash: string; active: boolean; locked: boolean }>(
    `select u.id, u.email, u.full_name as "fullName", u.role, u.service_point_id as "pointId", p.name as "pointName", u.company_id as "companyId", u.is_platform as platform, u.password_hash as hash,
       u.is_active and ${OPEN} as active, coalesce(u.locked_until > now(), false) as locked
     from users u join companies c on c.id=u.company_id left join service_points p on p.id=u.service_point_id where u.email=$1`, [email.trim().toLowerCase()]));
  // Vérifie toujours un mot de passe : le temps de réponse ne révèle pas si le compte existe.
  const matches = await verifyPassword(password, user?.hash ?? (await (decoy ??= hashPassword(randomToken()))));
  const ok = !!user && user.active && !user.locked && matches;

  const token = randomToken();
  await asSystem(async (tx) => {
    if (ok) {
      await tx.query("update users set failed_attempts=0, locked_until=null where id=$1", [user.id]);
      await tx.query("insert into staff_sessions (token_hash, user_id, expires_at) values ($1,$2, now() + $3::int * interval '1 hour')", [sha256(token), user.id, SESSION_HOURS]);
    } else if (user && !user.locked) {
      await tx.query(
        `update users set failed_attempts = case when failed_attempts + 1 >= $2::int then 0 else failed_attempts + 1 end,
           locked_until = case when failed_attempts + 1 >= $2::int then now() + interval '15 minutes' end where id=$1`, [user.id, MAX_FAILURES]);
    }
    await audit(tx, {
      actorType: ok ? "staff" : "anonymous", actorId: user?.id ?? null, action: "auth.login", entity: "user", entityId: user?.id ?? null,
      pointId: user?.pointId ?? null, success: ok, metadata: user?.locked ? { locked: true } : {},
    });
  });
  if (!ok) throw new AppError("unauthenticated", "Identifiants incorrects ou compte temporairement bloqué.");
  const { id, email: mail, fullName, role, pointId, pointName, companyId, platform } = user;
  return { token, staff: { id, email: mail, fullName, role, pointId, pointName, companyId, platform } };
}

export async function staffFromToken(token: string | undefined): Promise<Staff | null> {
  if (!token) return null;
  const [s] = await asSystem((tx) => tx.query<Staff>(
    `select u.id, u.email, u.full_name as "fullName", u.role, u.service_point_id as "pointId", p.name as "pointName", u.company_id as "companyId", u.is_platform as platform
     from staff_sessions s join users u on u.id=s.user_id join companies c on c.id=u.company_id left join service_points p on p.id=u.service_point_id
     where s.token_hash=$1 and s.expires_at > now() and u.is_active and ${OPEN}`, [sha256(token)]));
  return s ?? null;
}

export async function openSession(token: string) {
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: cookieSecure(), path: "/", maxAge: SESSION_HOURS * 3600 });
}
export async function closeSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await asSystem((tx) => tx.query("delete from staff_sessions where token_hash=$1", [sha256(token)]));
  jar.delete(COOKIE);
}

export const currentStaff = cache(async () => staffFromToken((await cookies()).get(COOKIE)?.value));

/** Pour les pages : à appeler dans CHAQUE page protégée, pas seulement dans le layout. */
export async function requireStaffPage(roles: Role[] = DESK, next?: string): Promise<Staff> {
  const s = await currentStaff();
  if (!s) redirect(`/connexion${next ? `?suite=${encodeURIComponent(next)}` : ""}`);
  if (!roles.includes(s.role)) redirect(homeOf(s));
  return s;
}

/** Pages de l'administration générale. */
export async function requirePlatformPage(next: string): Promise<Staff> {
  const s = await requireStaffPage(["admin"], next);
  if (!s.platform) redirect(homeOf(s));
  return s;
}

/** Pour les routes API. */
export async function requireStaffApi(roles: Role[] = DESK): Promise<Staff> {
  const s = await currentStaff();
  if (!s) throw new AppError("unauthenticated", "Votre session a expiré. Reconnectez-vous.");
  if (!roles.includes(s.role)) {
    await asSystem((tx) => audit(tx, { actorType: "staff", actorId: s.id, action: "access.denied", pointId: s.pointId, success: false, metadata: { role: s.role } }));
    throw new AppError("forbidden", "Votre rôle ne permet pas cette action.");
  }
  return s;
}

/** Pages de l'espace d'une entreprise. */
export async function requireCompanyPage(next: string, roles: Role[] = COMPANY_ROLES): Promise<Staff> {
  const s = await currentStaff();
  if (!s) redirect(`/connexion?suite=${encodeURIComponent(next)}`);
  if (!COMPANY_ROLES.includes(s.role)) redirect(homeOf(s));
  if (!roles.includes(s.role)) redirect("/espace");
  return s;
}
/** Routes API de l'espace d'une entreprise. */
export const requireCompanyApi = (roles: Role[] = COMPANY_ROLES) => requireStaffApi(roles);

/** Routes API de l'administration générale. */
export async function requirePlatformApi(): Promise<Staff> {
  const s = await requireStaffApi(["admin"]);
  if (!s.platform) {
    await asSystem((tx) => audit(tx, { actorType: "staff", actorId: s.id, action: "access.denied", success: false, metadata: { platform: false } }));
    throw new AppError("forbidden", "Réservé à l'administration générale.");
  }
  return s;
}
