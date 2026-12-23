import type { Staff } from "../auth/staff";
import { AIRTEL, managerFor, platformOnly } from "../companies/service";
import { asSystem } from "../db";
import { AppError } from "../errors";
import { audit } from "../security/audit";
import { addDays, localDate } from "../time";

export type SubStatus = "none" | "trial" | "active" | "ending" | "expired";
export type PayMethod = "especes" | "airtel_money" | "mobile_money" | "virement" | "autre";
export const PAY_METHODS: PayMethod[] = ["especes", "airtel_money", "mobile_money", "virement", "autre"];
export const ENDING_DAYS = 7;
export const GRACE_DAYS = 7;

export interface Plan { id: string; name: string; price: number | null; days: number; trial: boolean; active: boolean; sort: number }
export interface Subscription { id: string; planId: string | null; planName: string; price: number | null; trial: boolean; startsOn: string; endsOn: string; note: string; createdAt: Date }
export interface Payment { id: string; amount: number; method: PayMethod; reference: string; paidOn: string; createdAt: Date }
export interface BillingRow { slug: string; name: string; status: SubStatus; plan: string | null; endsOn: string | null; lastPayment: { amount: number; paidOn: string } | null }

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

export function statusOf(sub: { endsOn: string; trial: boolean } | null, today: string): SubStatus {
  if (!sub) return "none";
  const left = days(today, sub.endsOn);
  if (left < 0) return "expired";
  if (left <= ENDING_DAYS) return "ending";
  return sub.trial ? "trial" : "active";
}

const PLAN = `id, name, price, days, trial, is_active as active, sort`;
const SUB = `id, plan_id as "planId", plan_name as "planName", price, trial, starts_on::text as "startsOn", ends_on::text as "endsOn", note, created_at as "createdAt"`;

export async function listPlans(s: Staff): Promise<Plan[]> {
  platformOnly(s);
  return asSystem((tx) => tx.query<Plan>(`select ${PLAN} from plans order by sort, name`));
}

export async function savePlan(s: Staff, p: { id?: string; name: string; price: number | null; days: number; trial: boolean; active: boolean }): Promise<Plan> {
  platformOnly(s);
  if (p.price !== null && (!Number.isInteger(p.price) || p.price < 0)) throw new AppError("bad_request", "Prix invalide.");
  if (!Number.isInteger(p.days) || p.days < 1 || p.days > 3660) throw new AppError("bad_request", "Durée invalide.");
  return asSystem(async (tx) => {
    const [row] = p.id
      ? await tx.query<Plan>(`update plans set name=$2, price=$3, days=$4, trial=$5, is_active=$6 where id=$1 returning ${PLAN}`, [p.id, p.name, p.price, p.days, p.trial, p.active])
      : await tx.query<Plan>(`insert into plans (name, price, days, trial, is_active, sort) values ($1,$2,$3,$4,$5,(select coalesce(max(sort),0)+1 from plans)) returning ${PLAN}`, [p.name, p.price, p.days, p.trial, p.active]);
    if (!row) throw new AppError("not_found", "Formule introuvable.");
    await audit(tx, { actorType: "staff", actorId: s.id, action: "plan.save", entity: "plan", entityId: row.id });
    return row;
  });
}

/** Nouvel abonnement : à la suite de l'abonnement en cours, ou dès aujourd'hui s'il est terminé. */
export async function subscribe(s: Staff, slug: string, v: { planId: string; startsOn?: string; note?: string }, today = localDate()): Promise<Subscription> {
  const m = await managerFor(s, slug);
  if (v.startsOn && !DAY.test(v.startsOn)) throw new AppError("bad_request", "Date de début invalide.");
  return asSystem(async (tx) => {
    const [plan] = await tx.query<Plan>(`select ${PLAN} from plans where id=$1 and is_active`, [v.planId]);
    if (!plan) throw new AppError("not_found", "Formule introuvable.");
    const [last] = await tx.query<{ endsOn: string }>(`select ends_on::text as "endsOn" from subscriptions where company_id=$1 order by ends_on desc limit 1`, [m.companyId]);
    const start = v.startsOn ?? (last && last.endsOn >= today ? addDays(last.endsOn, 1) : today);
    const end = addDays(start, plan.days - 1);
    const [sub] = await tx.query<Subscription>(`insert into subscriptions (company_id, plan_id, plan_name, price, trial, starts_on, ends_on, note, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning ${SUB}`, [m.companyId, plan.id, plan.name, plan.price, plan.trial, start, end, v.note ?? "", s.id]);
    // Le chat coupé faute de renouvellement revient ; celui suspendu à la main reste suspendu.
    if (end >= today) await tx.query("update companies set is_active=true, suspended_by=null, revision=revision+1 where id=$1 and suspended_by='subscription'", [m.companyId]);
    await audit(tx, { actorType: "staff", actorId: s.id, action: "subscription.create", entity: "company", entityId: m.companyId });
    return sub!;
  });
}

/** Paiement reçu hors ligne, noté par l'administration : aucun paiement n'est encaissé par l'application. */
export async function addPayment(s: Staff, slug: string, v: { amount: number; method: PayMethod; reference: string; paidOn: string }): Promise<Payment> {
  const m = await managerFor(s, slug);
  if (!Number.isInteger(v.amount) || v.amount < 1 || v.amount > 100_000_000) throw new AppError("bad_request", "Montant invalide.");
  if (!PAY_METHODS.includes(v.method)) throw new AppError("bad_request", "Moyen de paiement invalide.");
  if (!DAY.test(v.paidOn)) throw new AppError("bad_request", "Date de paiement invalide.");
  return asSystem(async (tx) => {
    const [p] = await tx.query<Payment>(`insert into payments (company_id, subscription_id, amount, method, reference, paid_on, created_by)
      values ($1, (select id from subscriptions where company_id=$1 order by ends_on desc limit 1), $2, $3, $4, $5, $6)
      returning id, amount, method, reference, paid_on::text as "paidOn", created_at as "createdAt"`, [m.companyId, v.amount, v.method, v.reference.slice(0, 120), v.paidOn, s.id]);
    await audit(tx, { actorType: "staff", actorId: s.id, action: "payment.create", entity: "company", entityId: m.companyId });
    return p!;
  });
}

export async function companyBilling(s: Staff, slug: string, today = localDate()) {
  const m = await managerFor(s, slug);
  return asSystem(async (tx) => {
    const subscriptions = await tx.query<Subscription>(`select ${SUB} from subscriptions where company_id=$1 order by ends_on desc, created_at desc`, [m.companyId]);
    const payments = await tx.query<Payment>(`select id, amount, method, reference, paid_on::text as "paidOn", created_at as "createdAt" from payments where company_id=$1 order by paid_on desc, created_at desc`, [m.companyId]);
    const current = subscriptions[0] ?? null;
    return { status: statusOf(current, today), current, subscriptions, payments };
  });
}

export async function billingOverview(s: Staff, today = localDate()) {
  platformOnly(s);
  return asSystem(async (tx) => {
    const rows = await tx.query<{ slug: string; name: string; plan: string | null; endsOn: string | null; trial: boolean | null; amount: number | null; paidOn: string | null }>(`
      select c.slug, c.name, s.plan_name as plan, s.ends_on::text as "endsOn", s.trial, p.amount, p.paid_on::text as "paidOn"
      from companies c
      left join lateral (select plan_name, ends_on, trial from subscriptions where company_id=c.id order by ends_on desc limit 1) s on true
      left join lateral (select amount, paid_on from payments where company_id=c.id order by paid_on desc, created_at desc limit 1) p on true
      order by c.created_at desc`);
    const [{ revenue }] = (await tx.query<{ revenue: number }>(`select coalesce(sum(amount),0)::int as revenue from payments where to_char(paid_on,'YYYY-MM') = $1`, [today.slice(0, 7)])) as [{ revenue: number }];
    const list: BillingRow[] = rows.map((r) => ({
      slug: r.slug, name: r.name, plan: r.plan, endsOn: r.endsOn,
      status: statusOf(r.endsOn ? { endsOn: r.endsOn, trial: !!r.trial } : null, today),
      lastPayment: r.amount !== null && r.paidOn ? { amount: r.amount, paidOn: r.paidOn } : null,
    }));
    const count = (...st: SubStatus[]) => list.filter((r) => st.includes(r.status)).length;
    return { revenueMonth: revenue, active: count("active", "trial"), ending: count("ending"), expired: count("expired"), rows: list };
  });
}

/** Coupe les chats dont l'abonnement est fini depuis plus de 7 jours. Jamais Airtel, jamais sans abonnement. */
export async function suspendExpired(today = localDate()): Promise<number> {
  return asSystem(async (tx) => {
    const done = await tx.query<{ id: string }>(`update companies c set is_active=false, suspended_by='subscription', revision=revision+1
      where c.is_active and c.id <> $1 and (select max(ends_on) from subscriptions s where s.company_id=c.id) < $2::date returning c.id`, [AIRTEL, addDays(today, -GRACE_DAYS)]);
    for (const c of done) await audit(tx, { actorType: "system", action: "company.suspend.subscription", entity: "company", entityId: c.id });
    return done.length;
  });
}
