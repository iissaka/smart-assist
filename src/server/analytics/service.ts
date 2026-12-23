import type { Staff } from "../auth/staff";
import { config } from "../config";
import { asSystem } from "../db";

export type OriginFilter = "all" | "seed" | "demo_live" | "real";
export interface Measure { value: number | null; n: number }
export interface Kpis {
  waiting: number; inProgress: number; closed: number;
  /** Minutes : arrivée → début du traitement. */
  waitTime: Measure;
  /** Minutes : début du traitement → clôture. */
  handlingTime: Measure;
  /** Minutes : premier message au conseiller → clôture. */
  journeyTime: Measure;
  /** Minutes déclarées par l'agent à redemander des informations. */
  recollectTime: Measure;
  /** Parts de 0 à 1. */
  resolutionRate: Measure; firstContactRate: Measure; preparedRate: Measure; lookupRate: Measure; transferRate: Measure;
  satisfaction: Measure;
  byService: { code: string; label: string; n: number }[];
  byPoint: { id: string; label: string; n: number }[];
  perDay: { day: string; prepared: number; walkIn: number }[];
  byOrigin: { origin: "prepared" | "walk_in"; wait: number | null; handling: number | null; n: number }[];
  origins: { seed: number; demoLive: number; real: number };
}

const num = (v: number | null | undefined) => (v === null || v === undefined ? null : Number(v));

/**
 * Agrégats uniquement, aucun contenu de dossier. Un agent ou un superviseur est limité à son point,
 * quel que soit le filtre demandé ; l'administrateur voit tous les points.
 */
export async function getKpis(staff: Staff, opts: { pointId?: string | null; origin?: OriginFilter; days?: number } = {}): Promise<Kpis> {
  const pointId = staff.role === "admin" ? (opts.pointId ?? null) : staff.pointId;
  const origin = opts.origin && opts.origin !== "all" ? opts.origin : null;
  const days = opts.days ?? 30;
  const params = [pointId, origin, days];
  const scope = `($1::uuid is null or c.service_point_id=$1::uuid) and ($2::text is null or c.data_origin::text=$2) and c.submitted_at > now() - $3::int * interval '1 day'`;
  const minutes = (a: string, b: string) => `extract(epoch from (${b} - ${a})) / 60.0`;

  return asSystem(async (tx) => {
    const [m] = await tx.query<Record<string, number | null>>(
      `select
         count(*) filter (where c.status in ('submitted','accepted') and c.expires_at > now())::int as waiting,
         count(*) filter (where c.status in ('in_progress','info_requested') and c.expires_at > now())::int as in_progress,
         count(*) filter (where c.status='closed')::int as closed,
         avg(${minutes("c.arrived_at", "c.started_at")}) filter (where c.started_at >= c.arrived_at)::float8 as wait,
         count(*) filter (where c.started_at >= c.arrived_at)::int as wait_n,
         avg(${minutes("c.started_at", "c.closed_at")}) filter (where c.status='closed' and c.started_at is not null)::float8 as handling,
         count(*) filter (where c.status='closed' and c.started_at is not null)::int as handling_n,
         avg(${minutes("v.started_at", "c.closed_at")}) filter (where c.status='closed' and c.outcome <> 'no_show' and v.id is not null)::float8 as journey,
         count(*) filter (where c.status='closed' and c.outcome <> 'no_show' and v.id is not null)::int as journey_n,
         avg(c.recollect_minutes)::float8 as recollect, count(c.recollect_minutes)::int as recollect_n,
         count(*) filter (where c.status='closed' and c.outcome <> 'no_show')::int as visits,
         count(*) filter (where c.status='closed' and c.outcome='resolved')::int as resolved,
         count(*) filter (where c.status='closed' and c.outcome='resolved'
           and not exists (select 1 from case_events e where e.case_id=c.id and e.type='request_info'))::int as first_contact,
         count(*) filter (where c.arrived_at is not null)::int as arrived,
         count(*) filter (where c.arrived_at is not null and c.origin='prepared')::int as arrived_prepared
       from visit_cases c left join conversations v on v.id=c.conversation_id where ${scope}`, params);

    const [conv] = await tx.query<{ total: number; transferred: number }>(
      `select count(*)::int as total,
         count(*) filter (where exists (select 1 from visit_cases c where c.conversation_id=v.id and ($1::uuid is null or c.service_point_id=$1::uuid)))::int as transferred
       from conversations v where v.intent is not null and ($2::text is null or v.data_origin::text=$2) and v.started_at > now() - $3::int * interval '1 day'`, params);
    const [look] = await tx.query<{ total: number; found: number }>(
      `select count(*)::int as total, count(*) filter (where success)::int as found from audit_logs a
       where a.action='case.lookup' and ($1::uuid is null or a.service_point_id=$1::uuid)
         and ($2::text is null or coalesce(a.metadata->>'origin', $4)=$2) and a.at > now() - $3::int * interval '1 day'`,
      [...params, config.demoMode ? "demo_live" : "real"]);
    const [sat] = await tx.query<{ avg: number | null; n: number }>(
      `select avg(f.rating)::float8 as avg, count(*)::int as n from feedback f join visit_cases c on c.id=f.case_id where ${scope}`, params);
    const byService = await tx.query<{ code: string; label: string; n: number }>(
      `select s.code, s.label_fr as label, count(*)::int as n from visit_cases c join service_catalog s on s.code=c.service_code where ${scope} group by s.code order by n desc, label`, params);
    const byPoint = await tx.query<{ id: string; label: string; n: number }>(
      `select p.id, p.name as label, count(*)::int as n from visit_cases c join service_points p on p.id=c.service_point_id where ${scope} group by p.id order by n desc, label`, params);
    const perDay = await tx.query<Kpis["perDay"][number]>(
      `select to_char(d, 'YYYY-MM-DD') as day,
         count(c.id) filter (where c.origin='prepared')::int as prepared, count(c.id) filter (where c.origin='walk_in')::int as "walkIn"
       from generate_series((now() at time zone '${config.timezone}')::date - (least($3::int, 14) - 1), (now() at time zone '${config.timezone}')::date, interval '1 day') d
       left join visit_cases c on (c.submitted_at at time zone '${config.timezone}')::date = d::date and ${scope}
       group by d order by d`, params);
    const byOrigin = await tx.query<Kpis["byOrigin"][number]>(
      `select c.origin, avg(${minutes("c.arrived_at", "c.started_at")}) filter (where c.started_at >= c.arrived_at)::float8 as wait,
         avg(${minutes("c.started_at", "c.closed_at")})::float8 as handling, count(*)::int as n
       from visit_cases c where ${scope} and c.status='closed' and c.outcome <> 'no_show' group by c.origin order by c.origin`, params);
    const [o] = await tx.query<Kpis["origins"]>(
      `select count(*) filter (where c.data_origin='seed')::int as seed, count(*) filter (where c.data_origin='demo_live')::int as "demoLive",
         count(*) filter (where c.data_origin='real')::int as real from visit_cases c where ${scope}`, params);

    const rate = (a: number | null | undefined, b: number | null | undefined): Measure => ({ value: b ? Number(a) / Number(b) : null, n: Number(b ?? 0) });
    return {
      waiting: Number(m!.waiting), inProgress: Number(m!.in_progress), closed: Number(m!.closed),
      waitTime: { value: num(m!.wait), n: Number(m!.wait_n) },
      handlingTime: { value: num(m!.handling), n: Number(m!.handling_n) },
      journeyTime: { value: num(m!.journey), n: Number(m!.journey_n) },
      recollectTime: { value: num(m!.recollect), n: Number(m!.recollect_n) },
      resolutionRate: rate(m!.resolved, m!.visits), firstContactRate: rate(m!.first_contact, m!.visits),
      preparedRate: rate(m!.arrived_prepared, m!.arrived), lookupRate: rate(look!.found, look!.total),
      transferRate: rate(conv!.transferred, conv!.total),
      satisfaction: { value: num(sat!.avg), n: sat!.n },
      byService, byPoint, perDay, byOrigin, origins: o!,
    };
  });
}
