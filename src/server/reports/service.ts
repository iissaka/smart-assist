import type { Staff } from "../auth/staff";
import { companyById, managerFor, type Company } from "../companies/service";
import { config } from "../config";
import { reportIdOf, reportToken } from "../crypto";
import { asSystem, type Tx } from "../db";
import { AppError } from "../errors";
import { mailConfigured, sendMail } from "../mail";
import { audit } from "../security/audit";
import { dayStart, localDate } from "../time";

export type ReportKind = "daily" | "weekly" | "manual";
export type Frequency = "none" | "daily" | "weekly";
export interface ReportSettings { frequency: Frequency; email: string; phone: string }
interface Figures { chats: number; questions: number; answered: number | null }
export interface ReportData extends Figures { missed: string[]; top: { q: string; n: number }[]; previous: Figures }
export interface ReportRow { id: string; kind: ReportKind; from: Date; to: Date; createdAt: Date; emailedAt: Date | null; emailError: string | null; whatsappAt: Date | null; link: string }

export const REPORT_DAYS = 90;
const ROW = `id, kind, period_start as "from", period_end as "to", created_at as "createdAt", emailed_at as "emailedAt", email_error as "emailError", whatsapp_at as "whatsappAt"`;
const withLink = (r: Omit<ReportRow, "link">, base: string): ReportRow => ({ ...r, link: `${base}/rapport/${reportToken(r.id)}` });

async function figures(tx: Tx, companyId: string, from: Date, to: Date) {
  const [f] = await tx.query<{ chats: number; questions: number; missed: number }>(`
    select count(distinct v.id)::int as chats, count(*)::int as questions, count(*) filter (where m.unanswered)::int as missed
    from messages m join conversations v on v.id = m.conversation_id
    where v.company_id=$1 and not v.is_test and m.role='client' and m.created_at >= $2 and m.created_at < $3`, [companyId, from, to]);
  const { chats, questions, missed } = f!;
  return { chats, questions, answered: questions ? Math.round(((questions - missed) / questions) * 100) : null };
}

/** Chiffres d'une période [from, to), hors essais de l'administration, comparés à la période d'avant. */
export async function computeReport(companyId: string, from: Date, to: Date): Promise<ReportData> {
  const before = new Date(from.getTime() - (to.getTime() - from.getTime()));
  return asSystem(async (tx) => {
    const scope = `from messages m join conversations v on v.id = m.conversation_id
      where v.company_id=$1 and not v.is_test and m.role='client' and m.created_at >= $2 and m.created_at < $3`;
    const missed = await tx.query<{ q: string }>(`select q from (select (array_agg(m.content order by m.created_at))[1] as q, max(m.created_at) as at
      ${scope} and m.unanswered group by lower(trim(m.content))) t order by at desc limit 20`, [companyId, from, to]);
    const top = await tx.query<{ q: string; n: number }>(`select (array_agg(m.content order by m.created_at))[1] as q, count(*)::int as n
      ${scope} group by lower(trim(m.content)) order by n desc, min(m.created_at) limit 5`, [companyId, from, to]);
    return { ...(await figures(tx, companyId, from, to)), missed: missed.map((r) => r.q), top, previous: await figures(tx, companyId, before, from) };
  });
}

/** Rapport figé. Un seul par entreprise, type et début de période : renvoie null s'il existe déjà. */
export async function generateReport(companyId: string, kind: ReportKind, from: Date, to: Date, base: string): Promise<ReportRow | null> {
  const data = await computeReport(companyId, from, to);
  const [row] = await asSystem((tx) => tx.query<Omit<ReportRow, "link">>(`insert into company_reports (company_id, kind, period_start, period_end, data)
    values ($1,$2,$3,$4,$5::jsonb) on conflict (company_id, kind, period_start) do nothing returning ${ROW}`, [companyId, kind, from, to, JSON.stringify(data)]));
  return row ? withLink(row, base) : null;
}

export async function reportByToken(token: string): Promise<{ company: Company; report: ReportRow; data: ReportData } | null> {
  const id = reportIdOf(token);
  if (!id) return null;
  const [row] = await asSystem((tx) => tx.query<Omit<ReportRow, "link"> & { companyId: string; data: ReportData }>(
    `select ${ROW}, company_id as "companyId", data from company_reports where id=$1 and created_at > now() - make_interval(days => $2)`, [id, REPORT_DAYS]));
  if (!row) return null;
  const { companyId, data, ...report } = row;
  return { company: await companyById(companyId), report: { ...report, link: "" }, data };
}

const settingsOf = (tx: Tx, companyId: string) => tx.query<ReportSettings>(
  `select report_frequency as frequency, report_email as email, report_phone as phone from companies where id=$1`, [companyId]).then((r) => r[0]!);

export async function listReports(s: Staff, slug: string, base: string) {
  const m = await managerFor(s, slug);
  return asSystem(async (tx) => ({
    settings: await settingsOf(tx, m.companyId),
    reports: (await tx.query<Omit<ReportRow, "link">>(`select ${ROW} from company_reports where company_id=$1 order by created_at desc limit 60`, [m.companyId])).map((r) => withLink(r, base)),
    mail: mailConfigured(),
  }));
}

/** Rapports d'une entreprise dont le lien s'ouvre encore (90 jours). */
export const reportsOf = (companyId: string, base: string): Promise<ReportRow[]> => asSystem(async (tx) =>
  (await tx.query<Omit<ReportRow, "link">>(`select ${ROW} from company_reports where company_id=$1 and created_at > now() - make_interval(days => $2) order by created_at desc limit 60`,
    [companyId, REPORT_DAYS])).map((r) => withLink(r, base)));

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export async function setReportSettings(s: Staff, slug: string, v: ReportSettings) {
  const m = await managerFor(s, slug);
  const email = v.email.trim(), phone = v.phone.trim();
  if (!["none", "daily", "weekly"].includes(v.frequency)) throw new AppError("bad_request", "Rythme invalide.");
  if (email && !EMAIL.test(email)) throw new AppError("bad_request", "Adresse e-mail invalide.");
  if (phone && !/^\+?[\d\s.-]{6,30}$/.test(phone)) throw new AppError("bad_request", "Numéro WhatsApp invalide.");
  await asSystem(async (tx) => {
    await tx.query("update companies set report_frequency=$2, report_email=$3, report_phone=$4 where id=$1", [m.companyId, v.frequency, email, phone]);
    await audit(tx, { actorType: "staff", actorId: s.id, action: "report.settings", entity: "company", entityId: m.companyId });
  });
}

/** Rapport à la demande : depuis minuit, ou sur les 7 derniers jours. */
export async function generateNow(s: Staff, slug: string, span: "today" | "week", base: string): Promise<ReportRow> {
  const m = await managerFor(s, slug);
  const to = new Date();
  const from = span === "today" ? dayStart(localDate(to)) : new Date(to.getTime() - 7 * 86_400_000);
  const r = await generateReport(m.companyId, "manual", from, to, base);
  if (!r) throw new AppError("conflict", "Un rapport vient d'être créé. Réessayez dans un instant.");
  await traceReport(s, m.companyId, "report.create");
  return r;
}

const dayLabel = new Intl.DateTimeFormat("fr-FR", { timeZone: config.timezone, day: "numeric", month: "long", year: "numeric" });
export function periodLabel(r: Pick<ReportRow, "from" | "to">) {
  const a = dayLabel.format(r.from), b = dayLabel.format(new Date(r.to.getTime() - 1));
  return a === b ? `le ${a}` : `du ${a} au ${b}`;
}
const pct = (n: number | null) => (n === null ? "—" : `${n} %`);

export function whatsappText(name: string, r: Pick<ReportRow, "from" | "to" | "link">, d: ReportData) {
  return [`Rapport de votre chat ${name}`, `Activité ${periodLabel(r)}`, "",
    `Conversations : ${d.chats}`, `Questions posées : ${d.questions}`, `Réponses trouvées : ${pct(d.answered)}`, `Questions sans réponse : ${d.missed.length}`, "",
    `Le détail : ${r.link}`].join("\n");
}
export const whatsappUrl = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Envoi par e-mail, sans contrôle d'accès : appelé par la minuterie ou après managerFor. */
export async function emailReportById(id: string, base: string): Promise<ReportRow> {
  const [row] = await asSystem((tx) => tx.query<Omit<ReportRow, "link"> & { companyId: string; data: ReportData }>(`select ${ROW}, company_id as "companyId", data from company_reports where id=$1`, [id]));
  if (!row) throw new AppError("not_found", "Rapport introuvable.");
  const { companyId, data, ...rest } = row;
  const report = withLink(rest, base);
  const company = await companyById(companyId);
  const { email } = await asSystem((tx) => settingsOf(tx, companyId));
  const fail = async (message: string) => {
    await asSystem((tx) => tx.query("update company_reports set email_error=$2 where id=$1", [id, message]));
    throw new AppError("bad_request", message);
  };
  if (!mailConfigured()) return fail("E-mail non configuré : renseignez SMTP_HOST dans .env.local.");
  if (!email) return fail("Adresse e-mail du rapport manquante.");
  const text = whatsappText(company.name, report, data);
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1a1a1a;line-height:1.5">${escape(text).replace(/\n/g, "<br>")
    .replace(escape(report.link), `<a href="${escape(report.link)}">${escape(report.link)}</a>`)}</div>`;
  try {
    await sendMail({ to: email, subject: `Rapport de votre chat ${company.name} — ${periodLabel(report)}`, text, html });
  } catch (e) {
    return fail(`L'e-mail n'est pas parti : ${e instanceof Error ? e.message : "erreur inconnue"}`.slice(0, 300));
  }
  const [sent] = await asSystem((tx) => tx.query<Omit<ReportRow, "link">>(`update company_reports set emailed_at=now(), email_error=null where id=$1 returning ${ROW}`, [id]));
  return withLink(sent!, base);
}

const traceReport = (s: Staff, companyId: string, action: string) =>
  asSystem((tx) => audit(tx, { actorType: "staff", actorId: s.id, action, entity: "company", entityId: companyId }));
const ownReport = async (s: Staff, slug: string, id: string) => {
  const m = await managerFor(s, slug);
  const [r] = await asSystem((tx) => tx.query<{ id: string }>("select id from company_reports where id=$1 and company_id=$2", [id, m.companyId]));
  if (!r) throw new AppError("not_found", "Rapport introuvable.");
  return m.companyId;
};
export async function emailReport(s: Staff, slug: string, id: string, base: string) {
  const companyId = await ownReport(s, slug, id);
  const sent = await emailReportById(id, base);
  await traceReport(s, companyId, "report.email");
  return sent;
}
export async function markWhatsapp(s: Staff, slug: string, id: string) {
  const companyId = await ownReport(s, slug, id);
  const [r] = await asSystem((tx) => tx.query<Omit<ReportRow, "link">>(`update company_reports set whatsapp_at=now() where id=$1 returning ${ROW}`, [id]));
  await traceReport(s, companyId, "report.whatsapp");
  return r!;
}
