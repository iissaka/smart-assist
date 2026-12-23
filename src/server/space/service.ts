import { COMPANY_ROLES, type Staff } from "../auth/staff";
import { statusOf, type SubStatus } from "../billing/service";
import { companyById, dismissFor, missingFor, teachFor, type Company } from "../companies/service";
import { config } from "../config";
import { asSystem } from "../db";
import { AppError } from "../errors";
import { reportsOf, type ReportRow } from "../reports/service";
import { audit } from "../security/audit";
import { addDays, dayStart, localDate, weekday } from "../time";

/**
 * Espace d'une entreprise (/espace). Chaque lecture filtre sur l'entreprise de la session :
 * un compte ne voit jamais les données d'une autre entreprise.
 */
export function inSpace(s: Staff): string {
  if (!COMPANY_ROLES.includes(s.role)) throw new AppError("forbidden", "Réservé aux comptes de l'entreprise.");
  return s.companyId;
}
export function ownerOnly(s: Staff): string {
  const id = inSpace(s);
  if (s.role !== "owner") throw new AppError("forbidden", "Réservé au gérant de l'entreprise.");
  return id;
}

export interface Figures { chats: number; questions: number; answered: number | null; missed: number }
export interface SpaceHome {
  company: Company;
  periods: { day: Figures; week: Figures; month: Figures };
  daily: { day: string; chats: number }[];
  top: { q: string; n: number }[];
  sub: { status: SubStatus; plan: string | null; endsOn: string | null };
  open: { questions: number; leads: number };
}

const SCOPE = `from messages m join conversations v on v.id = m.conversation_id
  where v.company_id=$1 and not v.is_test and m.role='client' and m.created_at >= $2 and m.created_at < $3`;

async function figures(companyId: string, from: Date, to: Date): Promise<Figures> {
  const [f] = await asSystem((tx) => tx.query<{ chats: number; questions: number; missed: number }>(
    `select count(distinct v.id)::int as chats, count(*)::int as questions, count(*) filter (where m.unanswered)::int as missed ${SCOPE}`, [companyId, from, to]));
  const { chats, questions, missed } = f!;
  return { chats, questions, missed, answered: questions ? Math.round(((questions - missed) / questions) * 100) : null };
}

export async function spaceHome(s: Staff, today = localDate()): Promise<SpaceHome> {
  const id = inSpace(s);
  const end = dayStart(addDays(today, 1)), since = (n: number) => dayStart(addDays(today, -(n - 1)));
  const [day, week, month] = await Promise.all([figures(id, since(1), end), figures(id, since(7), end), figures(id, since(30), end)]);
  const rows = await asSystem(async (tx) => ({
    daily: await tx.query<{ day: string; chats: number }>(`select to_char(m.created_at at time zone $4, 'YYYY-MM-DD') as day, count(distinct v.id)::int as chats ${SCOPE} group by 1`,
      [id, since(30), end, config.timezone]),
    top: await tx.query<{ q: string; n: number }>(`select (array_agg(m.content order by m.created_at))[1] as q, count(*)::int as n ${SCOPE}
      group by lower(trim(m.content)) order by n desc, min(m.created_at) limit 5`, [id, since(30), end]),
    sub: (await tx.query<{ planName: string; endsOn: string; trial: boolean }>(
      `select plan_name as "planName", ends_on::text as "endsOn", trial from subscriptions where company_id=$1 order by ends_on desc, created_at desc limit 1`, [id]))[0] ?? null,
    leads: (await tx.query<{ n: number }>("select count(*)::int as n from company_leads where company_id=$1 and status='new'", [id]))[0]!.n,
  }));
  const perDay = new Map(rows.daily.map((r) => [r.day, r.chats]));
  return {
    company: await companyById(id),
    periods: { day, week, month },
    daily: Array.from({ length: 30 }, (_, i) => addDays(today, i - 29)).map((d) => ({ day: d, chats: perDay.get(d) ?? 0 })),
    top: rows.top,
    sub: { status: statusOf(rows.sub, today), plan: rows.sub?.planName ?? null, endsOn: rows.sub?.endsOn ?? null },
    open: { questions: (await missingFor(id, 99)).length, leads: rows.leads },
  };
}

/** 12 dernières semaines (du lundi au dimanche), la semaine en cours comprise. */
export async function spaceTrend(s: Staff, weeks = 12, today = localDate()): Promise<{ week: string; chats: number; questions: number; answered: number | null }[]> {
  const id = inSpace(s);
  const monday = addDays(today, -((weekday(today) + 6) % 7));
  const first = addDays(monday, -7 * (weeks - 1));
  const rows = await asSystem((tx) => tx.query<{ week: string; chats: number; questions: number; missed: number }>(
    `select to_char(date_trunc('week', m.created_at at time zone $4), 'YYYY-MM-DD') as week, count(distinct v.id)::int as chats, count(*)::int as questions,
       count(*) filter (where m.unanswered)::int as missed ${SCOPE} group by 1`, [id, dayStart(first), dayStart(addDays(today, 1)), config.timezone]));
  const byWeek = new Map(rows.map((r) => [r.week, r]));
  return Array.from({ length: weeks }, (_, i) => addDays(first, 7 * i)).map((week) => {
    const r = byWeek.get(week);
    return { week, chats: r?.chats ?? 0, questions: r?.questions ?? 0, answered: r?.questions ? Math.round(((r.questions - r.missed) / r.questions) * 100) : null };
  });
}

export interface ConversationLine { id: string; startedAt: Date; lastActiveAt: Date; questions: number; missed: number }
export const PAGE = 25;
export async function spaceConversations(s: Staff, page = 0): Promise<ConversationLine[]> {
  const id = inSpace(s);
  return asSystem((tx) => tx.query<ConversationLine>(`select v.id, v.started_at as "startedAt", v.last_active_at as "lastActiveAt",
      count(m.id) filter (where m.role='client')::int as questions, count(m.id) filter (where m.unanswered)::int as missed
    from conversations v left join messages m on m.conversation_id=v.id
    where v.company_id=$1 and not v.is_test and v.erased_at is null
    group by v.id having count(m.id) filter (where m.role='client') > 0
    order by v.last_active_at desc limit $2 offset $3`, [id, PAGE, Math.max(0, Math.floor(page)) * PAGE]));
}

export interface ConversationRead { id: string; startedAt: Date; messages: { role: "client" | "assistant"; content: string; unanswered: boolean; createdAt: Date }[] }
/** Messages tels qu'enregistrés : numéros, codes et secrets déjà masqués. Chaque lecture est journalisée. */
export async function spaceConversation(s: Staff, conversationId: string): Promise<ConversationRead | null> {
  const id = inSpace(s);
  if (!/^[0-9a-f-]{36}$/.test(conversationId)) return null;
  return asSystem(async (tx) => {
    const [c] = await tx.query<{ id: string; startedAt: Date }>(`select id, started_at as "startedAt" from conversations where id=$1 and company_id=$2 and not is_test and erased_at is null`, [conversationId, id]);
    if (!c) return null;
    const messages = await tx.query<ConversationRead["messages"][number]>(
      `select role, content, unanswered, created_at as "createdAt" from messages where conversation_id=$1 and role in ('client','assistant') order by id`, [c.id]);
    await audit(tx, { actorType: "staff", actorId: s.id, action: "space.conversation.read", entity: "conversation", entityId: c.id });
    return { ...c, messages };
  });
}

export const spaceQuestions = (s: Staff) => missingFor(inSpace(s), 40);

export async function spaceAnswer(s: Staff, question: string, answer: string) {
  const id = inSpace(s);
  await teachFor(id, question, answer);
  await asSystem((tx) => audit(tx, { actorType: "staff", actorId: s.id, action: "space.question.answer", entity: "company", entityId: id }));
}
export async function spaceDismiss(s: Staff, question: string) {
  const id = inSpace(s);
  await dismissFor(id, question);
  await asSystem((tx) => audit(tx, { actorType: "staff", actorId: s.id, action: "space.question.dismiss", entity: "company", entityId: id }));
}

export const spaceReports = (s: Staff, base: string): Promise<ReportRow[]> => reportsOf(inSpace(s), base);

export interface JournalLine { at: Date; who: string; action: string; success: boolean }
/** Actions des comptes de l'entreprise (connexions, réponses, comptes). Réservé au gérant. */
export async function spaceJournal(s: Staff): Promise<JournalLine[]> {
  const id = ownerOnly(s);
  return asSystem((tx) => tx.query<JournalLine>(`select a.at, u.full_name as who, a.action, a.success from audit_logs a join users u on u.id=a.actor_id
    where u.company_id=$1 and u.role::text in ('owner','member') order by a.at desc limit 100`, [id]));
}
