import type { Staff } from "../auth/staff";
import { billingOverview, type BillingRow, type SubStatus } from "../billing/service";
import { listCompanies, listRequests, platformOnly, type CompanyRow } from "../companies/service";
import { config } from "../config";
import { asSystem } from "../db";
import { addDays, dayStart, localDate } from "../time";

export type Tone = "ok" | "watch" | "blocked";
export interface Health { tone: Tone; reason: string }
export type CompanyLine = CompanyRow & { health: Health };

/** À partir de combien de questions sans réponse (30 jours) une entreprise est à surveiller. */
const MISSED_ALERT = 5;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/**
 * État d'une entreprise pour l'administration générale. La première règle qui s'applique gagne.
 * Airtel (moteur « visits ») n'a ni abonnement ni fichiers obligatoires : seules la suspension et les questions comptent.
 */
export function healthOf(c: { active: boolean; engine: "standard" | "visits"; files: number; missed: number }, sub: { status: SubStatus; endsOn: string | null }, today: string): Health {
  const standard = c.engine === "standard";
  if (!c.active) return { tone: "blocked", reason: "Suspendu" };
  if (standard && sub.status === "expired") return { tone: "blocked", reason: "Abonnement expiré" };
  if (standard && c.files === 0) return { tone: "watch", reason: "Aucun fichier" };
  if (standard && sub.status === "none") return { tone: "watch", reason: "Sans abonnement" };
  if (standard && sub.status === "ending" && sub.endsOn) {
    const left = daysBetween(today, sub.endsOn);
    return { tone: "watch", reason: `Abonnement : fin ${left <= 0 ? "aujourd'hui" : left === 1 ? "demain" : `dans ${left} jours`}` };
  }
  if (c.missed >= MISSED_ALERT) return { tone: "watch", reason: `${c.missed} questions sans réponse` };
  return { tone: "ok", reason: "En ordre" };
}

export function withHealth(companies: CompanyRow[], billing: BillingRow[], today: string): CompanyLine[] {
  const sub = new Map(billing.map((b) => [b.slug, b]));
  return companies.map((c) => {
    const b = sub.get(c.slug);
    return { ...c, health: healthOf(c, { status: b?.status ?? "none", endsOn: b?.endsOn ?? null }, today) };
  });
}

export interface PlatformHome {
  revenueMonth: number;
  active: number;
  suspended: number;
  chats: number;
  renew: number;
  daily: { day: string; chats: number }[];
  todo: { requests: number; renew: number; noFile: number; missed: number; leads: number };
  top: CompanyLine[];
}

/** Tableau de bord de l'administration générale : toutes les entreprises, 30 derniers jours. */
export async function platformHome(s: Staff, today = localDate()): Promise<PlatformHome> {
  platformOnly(s);
  const [companies, billing, requests] = [await listCompanies(s), await billingOverview(s, today), await listRequests(s)];
  const from = dayStart(addDays(today, -29)), to = dayStart(addDays(today, 1));
  const { daily, leads } = await asSystem(async (tx) => ({
    daily: await tx.query<{ day: string; chats: number }>(`select to_char(m.created_at at time zone $3, 'YYYY-MM-DD') as day, count(distinct v.id)::int as chats
      from messages m join conversations v on v.id=m.conversation_id
      where not v.is_test and m.role='client' and m.created_at >= $1 and m.created_at < $2 group by 1`, [from, to, config.timezone]),
    leads: (await tx.query<{ n: number }>("select count(*)::int as n from company_leads where status='new'"))[0]!.n,
  }));
  const perDay = new Map(daily.map((r) => [r.day, r.chats]));
  const days = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29)).map((day) => ({ day, chats: perDay.get(day) ?? 0 }));
  const lines = withHealth(companies, billing.rows, today);
  const renew = billing.ending + billing.expired;
  return {
    revenueMonth: billing.revenueMonth,
    active: companies.filter((c) => c.active).length,
    suspended: companies.filter((c) => !c.active).length,
    chats: days.reduce((n, d) => n + d.chats, 0),
    renew,
    daily: days,
    todo: {
      requests: requests.filter((r) => r.status === "new").length,
      renew,
      noFile: companies.filter((c) => c.engine === "standard" && c.files === 0).length,
      missed: companies.reduce((n, c) => n + c.missed, 0),
      leads,
    },
    top: [...lines].sort((a, b) => b.chats - a.chats || a.name.localeCompare(b.name, "fr")).slice(0, 5),
  };
}
