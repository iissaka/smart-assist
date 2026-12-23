import type { DomainCode } from "../workflow/definitions";
import { config } from "../config";
import { withActor, type Actor, type Tx } from "../db";
import { AppError } from "../errors";
import { audit } from "../security/audit";
import { distanceKm, estimateMinutes, type LatLng } from "./geo";
import { localDate, viewHours, type ExceptionDay, type HourRange, type HoursView } from "./hours";

export interface PointView {
  id: string; code: string; name: string; kind: "agence" | "point_agree" | "revendeur";
  capabilitiesConfirmed: boolean; city: string; district: string; address: string; lat: number; lng: number;
  phone: string | null; services: string[]; hours: HoursView; ranges: HourRange[]; exceptions: ExceptionDay[];
  hoursSource: string | null; usualCloses: string | null; isActive: boolean; isFictional: boolean;
  /** Agence, ou point agréé aux capacités confirmées. En démonstration, un point public réel s'affiche mais ne reçoit jamais de dossier : aucune agence réelle ne le lirait. */
  acceptsCases: boolean;
}
export interface RankedPoint extends PointView { distanceKm: number | null; minutes: { walk: number; drive: number } | null; offersService: boolean }

type Row = Omit<PointView, "hours" | "acceptsCases" | "isFictional"> & { hoursStatus: "verified" | "unverified" | "unknown"; verifiedAt: string | null; dataOrigin: string };

async function load(tx: Tx, id?: string): Promise<PointView[]> {
  const rows = await tx.query<Row>(
    `select p.id, p.code, p.name, p.kind, p.capabilities_confirmed as "capabilitiesConfirmed", p.city, p.district, p.address,
       p.lat, p.lng, p.phone, p.is_active as "isActive", p.hours_source as "hoursSource", p.hours_status as "hoursStatus",
       to_char(p.hours_verified_at, 'YYYY-MM-DD') as "verifiedAt", p.data_origin as "dataOrigin", to_char(p.usual_closes, 'HH24:MI') as "usualCloses",
       coalesce((select json_agg(s.service_code order by s.service_code) from service_point_services s where s.service_point_id = p.id), '[]') as services,
       coalesce((select json_agg(json_build_object('weekday', h.weekday, 'opens', to_char(h.opens, 'HH24:MI'), 'closes', to_char(h.closes, 'HH24:MI')) order by h.weekday, h.opens)
                 from service_hours h where h.service_point_id = p.id), '[]') as ranges,
       coalesce((select json_agg(json_build_object('date', to_char(e.on_date, 'YYYY-MM-DD'), 'isClosed', e.is_closed, 'opens', to_char(e.opens, 'HH24:MI'),
                   'closes', to_char(e.closes, 'HH24:MI'), 'reason', e.reason, 'isConfirmed', e.is_confirmed) order by e.on_date)
                 from service_exceptions e where e.service_point_id = p.id and e.on_date >= $2::date), '[]') as exceptions
     from service_points p where ($1::uuid is null or p.id = $1::uuid) order by p.city, p.name`,
    [id ?? null, localDate()],
  );
  return rows.map(({ hoursStatus, verifiedAt, dataOrigin, ...r }) => ({
    ...r,
    hours: viewHours({ status: hoursStatus, verifiedAt, ranges: r.ranges, exceptions: r.exceptions, usualCloses: r.usualCloses }),
    isFictional: dataOrigin !== "real",
    acceptsCases: r.isActive && (r.kind === "agence" || (r.kind === "point_agree" && r.capabilitiesConfirmed)) && !(config.demoMode && dataOrigin === "real"),
  }));
}

export const listPoints = (actor: Actor = { kind: "public" }) => withActor(actor, (tx) => load(tx));
export const getPoint = async (id: string, actor: Actor = { kind: "public" }) => (await withActor(actor, (tx) => load(tx, id)))[0] ?? null;
export const loadPoint = async (tx: Tx, id: string) => (await load(tx, id))[0] ?? null;

/** Classe les points : service confirmé d'abord, puis proximité. La position reçue n'est jamais enregistrée. */
export async function searchPoints(opts: { near?: LatLng | null; service?: DomainCode | null; city?: string | null }): Promise<RankedPoint[]> {
  const ranked = (await listPoints()).map((p): RankedPoint => {
    const km = opts.near ? distanceKm(opts.near, p) : null;
    const offers = !opts.service || opts.service === "other" || opts.service === "products_info" || p.services.includes(opts.service)
      || (p.kind === "agence" && !p.services.length); // services non renseignés : une agence reste proposée, sans rien affirmer
    return { ...p, distanceKm: km === null ? null : Math.round(km * 10) / 10, minutes: km === null ? null : estimateMinutes(km), offersService: offers };
  });
  const tier = (p: RankedPoint) => (p.acceptsCases && p.offersService ? 0 : p.acceptsCases ? 1 : 2);
  const closedNow = (p: RankedPoint) => (p.hours.state === "open" ? 0 : 0.4); // à distance voisine, préférer un point ouvert
  return ranked
    .filter((p) => !opts.city || p.city === opts.city)
    .sort((a, b) => tier(a) - tier(b) || (a.distanceKm ?? 0) + closedNow(a) - (b.distanceKm ?? 0) - closedNow(b) || a.name.localeCompare(b.name));
}

/** Les points à proposer au client : trois au plus à moins de 80 km, sinon le plus proche, avec sa distance. */
export async function closestPoints(at: LatLng, service: DomainCode | null = null) {
  const all = (await searchPoints({ near: at, service })).filter((x) => x.isActive && (x.acceptsCases || !x.isFictional));
  const able = all.filter((x) => x.offersService);
  const ranked = (able.length ? able : all).sort((a, b) => a.distanceKm! - b.distanceKm!);
  const close = ranked.filter((x) => x.distanceKm! <= 80).slice(0, 3);
  return { points: close.length ? close : ranked.slice(0, 1), farKm: close.length || !ranked[0] ? null : Math.round(ranked[0].distanceKm!) };
}

export interface PointInput {
  code: string; name: string; kind: PointView["kind"]; capabilitiesConfirmed: boolean; city: string; district: string; address: string;
  lat: number; lng: number; phone: string | null; hoursStatus: "verified" | "unverified" | "unknown"; hoursVerifiedAt: string | null;
  hoursSource: string | null; usualCloses: string | null; isActive: boolean; services: string[]; ranges: HourRange[]; exceptions: ExceptionDay[];
  /** Point réel, repris d'une source publique citée dans hoursSource. */
  isPublic: boolean;
}

export async function savePoint(admin: Extract<Actor, { kind: "staff" }>, input: PointInput, id: string | null, origin: string) {
  if (admin.role !== "admin") throw new AppError("forbidden", "Réservé à l'administration.");
  const v = [input.code, input.name, input.kind, input.capabilitiesConfirmed, input.city, input.district, input.address, input.lat, input.lng,
    input.phone, input.hoursStatus, input.hoursVerifiedAt, input.hoursSource, input.isActive, input.usualCloses];
  const savedId = await withActor(admin, async (tx) => {
    const [dup] = await tx.query("select 1 from service_points where code=$1 and id is distinct from $2::uuid", [input.code, id]);
    if (dup) throw new AppError("conflict", "Ce code est déjà utilisé par un autre point de service.");
    const [row] = id
      ? await tx.query<{ id: string }>(`update service_points set code=$1,name=$2,kind=$3,capabilities_confirmed=$4,city=$5,district=$6,address=$7,lat=$8,lng=$9,
          phone=$10,hours_status=$11,hours_verified_at=$12,hours_source=$13,is_active=$14,usual_closes=$15,updated_at=now(),
          data_origin=case when $17 then 'real' when data_origin='real' then $18 else data_origin end where id=$16 returning id`, [...v, id, input.isPublic, origin])
      : await tx.query<{ id: string }>(`insert into service_points (code,name,kind,capabilities_confirmed,city,district,address,lat,lng,phone,hours_status,hours_verified_at,
          hours_source,is_active,usual_closes,data_origin) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning id`, [...v, input.isPublic ? "real" : origin]);
    if (!row) throw new AppError("not_found", "Point de service introuvable.");
    for (const t of ["service_hours", "service_exceptions", "service_point_services"]) await tx.query(`delete from ${t} where service_point_id=$1`, [row.id]);
    for (const r of input.ranges) await tx.query("insert into service_hours (service_point_id,weekday,opens,closes) values ($1,$2,$3,$4)", [row.id, r.weekday, r.opens, r.closes]);
    for (const e of input.exceptions) {
      await tx.query("insert into service_exceptions (service_point_id,on_date,is_closed,opens,closes,reason,is_confirmed) values ($1,$2,$3,$4,$5,$6,$7)",
        [row.id, e.date, e.isClosed, e.isClosed ? null : e.opens, e.isClosed ? null : e.closes, e.reason, e.isConfirmed]);
    }
    for (const s of input.services) await tx.query("insert into service_point_services (service_point_id,service_code) values ($1,$2)", [row.id, s]);
    return row.id;
  });
  await withActor({ kind: "system" }, (tx) => audit(tx, {
    actorType: "staff", actorId: admin.userId, action: id ? "point.update" : "point.create", entity: "service_point", entityId: savedId, pointId: savedId,
  }));
  return savedId;
}
