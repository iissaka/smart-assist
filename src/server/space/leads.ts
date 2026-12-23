import type { Staff } from "../auth/staff";
import { AIRTEL, companyBySlug } from "../companies/service";
import { asSystem } from "../db";
import { AppError } from "../errors";
import { audit } from "../security/audit";
import { rateLimit } from "../security/rate-limit";
import { redact } from "../security/redact";
import { inSpace } from "./service";

/** Une demande de rappel est effacée après ce nombre de jours, traitée ou non. */
export const LEAD_DAYS = 30;
const PHONE = /^[0-9 +().-]{6,20}$/;

export interface LeadInput { name: string; phone: string; question: string; consent: true }
/**
 * Le client demande à être rappelé, depuis le chat, avec son accord explicite.
 * Le numéro ne passe pas par les messages (qui masquent les numéros) ; la question jointe, elle, est masquée.
 */
export async function addLead(slug: string, clientKey: string, v: LeadInput) {
  if (v.consent !== true) throw new AppError("bad_request", "Cochez la case d'accord pour être rappelé.");
  const company = await companyBySlug(slug);
  if (!company) throw new AppError("not_found", "Ce chat n'existe pas.");
  if (company.id === AIRTEL || company.engine !== "standard") throw new AppError("bad_request", "Le chat Airtel oriente vers un point de service : il ne prend pas de demande de rappel.");
  const name = v.name.trim(), phone = v.phone.trim();
  if (name.length < 2 || name.length > 80) throw new AppError("bad_request", "Indiquez votre nom.");
  if (!PHONE.test(phone) || phone.replace(/\D/g, "").length < 6) throw new AppError("bad_request", "Ce numéro de téléphone n'est pas valable.");
  await rateLimit("lead", clientKey, 3, 3600);
  const question = redact(v.question.trim()).text.slice(0, 500);
  await asSystem(async (tx) => {
    const [row] = await tx.query<{ id: string }>("insert into company_leads (company_id, name, phone, question) values ($1,$2,$3,$4) returning id", [company.id, name, phone, question]);
    await audit(tx, { actorType: "client", action: "lead.create", entity: "company", entityId: company.id, metadata: { lead: row!.id } });
  });
}

export interface Lead { id: string; name: string; phone: string; question: string; status: "new" | "done"; createdAt: Date; doneAt: Date | null }
export async function spaceLeads(s: Staff): Promise<Lead[]> {
  const id = inSpace(s);
  return asSystem((tx) => tx.query<Lead>(`select id, name, phone, question, status, created_at as "createdAt", done_at as "doneAt"
    from company_leads where company_id=$1 order by status='done', created_at desc limit 200`, [id]));
}

export async function setLeadDone(s: Staff, leadId: string, done: boolean) {
  const id = inSpace(s);
  await asSystem(async (tx) => {
    const rows = /^[0-9a-f-]{36}$/.test(leadId) ? await tx.query(`update company_leads set status=$3, done_at=case when $4 then now() end, done_by=case when $4 then $5::uuid end
      where id=$1 and company_id=$2 returning id`, [leadId, id, done ? "done" : "new", done, s.id]) : [];
    if (!rows.length) throw new AppError("not_found", "Demande introuvable.");
    await audit(tx, { actorType: "staff", actorId: s.id, action: done ? "lead.done" : "lead.reopen", entity: "lead", entityId: leadId });
  });
}

/** Lancée par la minuterie : efface les demandes de plus de 30 jours. */
export const purgeLeads = () => asSystem(async (tx) =>
  (await tx.query("delete from company_leads where created_at < now() - make_interval(days => $1) returning id", [LEAD_DAYS])).length);
