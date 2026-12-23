import type { Staff } from "../auth/staff";
import { config, liveOrigin } from "../config";
import { newReference, randomToken, sha256 } from "../crypto";
import { asSystem, withActor, type Tx } from "../db";
import { AppError } from "../errors";
import { audit } from "../security/audit";
import { redact } from "../security/redact";
import { DOMAINS, type DomainCode } from "../workflow/definitions";
import { insertChecklist, normalizeReference } from "./client";
import type { CaseDetails } from "./content";
import { expireStale } from "./retention";
import { blockedReason, closableOutcomes, type CaseAction, type CaseStatus, type Outcome } from "./status";

const actorOf = (s: Staff) => ({ kind: "staff", userId: s.id, role: s.role, pointId: s.pointId, companyId: s.companyId }) as const;
const NOT_FOUND = "Dossier introuvable ou non accessible depuis votre point de service.";
const requirePoint = (s: Staff) => {
  if (s.role === "admin" || !s.pointId) throw new AppError("forbidden", "L'administration consulte les dossiers. Seuls les agents du point de service les traitent.");
};

export interface CaseRow {
  id: string; reference: string; origin: "prepared" | "walk_in"; serviceCode: DomainCode; serviceLabel: string; pointName: string; summary: string;
  priority: "normal" | "elevated" | "high"; priorityReason: string; status: CaseStatus; submittedAt: Date; arrivedAt: Date | null;
  acceptedAt: Date | null; startedAt: Date | null; closedAt: Date | null; assignedTo: string | null; assigneeName: string | null;
  hasConsent: boolean; transcriptShared: boolean; dataOrigin: "seed" | "demo_live" | "real"; locale: string;
}
const COLUMNS = `c.id, c.reference, c.origin, c.service_code as "serviceCode", s.label_fr as "serviceLabel", p.name as "pointName", c.summary, c.priority,
  c.priority_reason as "priorityReason", c.status, c.submitted_at as "submittedAt", c.arrived_at as "arrivedAt", c.accepted_at as "acceptedAt",
  c.started_at as "startedAt", c.closed_at as "closedAt", c.assigned_to as "assignedTo", u.full_name as "assigneeName", c.locale,
  has_consent(c.id,'summary') as "hasConsent", has_consent(c.id,'transcript') as "transcriptShared", c.data_origin as "dataOrigin"`;
const FROM = `from visit_cases c join service_catalog s on s.code=c.service_code join service_points p on p.id=c.service_point_id left join users u on u.id=c.assigned_to`;

export interface CaseFilter { status?: string | null; service?: string | null; q?: string | null; origin?: string | null; limit?: number }

/** File d'attente : clients présents d'abord, puis priorité, puis ancienneté. Les dossiers clôturés viennent en dernier. */
export async function listCases(staff: Staff, f: CaseFilter = {}): Promise<CaseRow[]> {
  await expireStale();
  return withActor(actorOf(staff), (tx) => tx.query<CaseRow>(
    `select ${COLUMNS} ${FROM}
     where ($1::text is null or ($1='open' and c.status <> 'closed') or c.status::text=$1)
       and ($2::text is null or c.service_code=$2)
       and ($3::text is null or c.reference ilike '%'||$3||'%' or unaccent(c.summary) ilike '%'||unaccent($3)||'%')
       and ($4::text is null or c.origin::text=$4)
     order by (c.status='closed'), (c.arrived_at is null), case c.priority when 'high' then 0 when 'elevated' then 1 else 2 end,
       case when c.status='closed' then -extract(epoch from c.closed_at) else extract(epoch from c.submitted_at) end
     limit $5::int`,
    [f.status || null, f.service || null, f.q?.trim().replace(/[%_\\]/g, "\\$&") || null, f.origin || null, f.limit ?? 100]));
}

export interface CaseFull extends CaseRow {
  details: Partial<CaseDetails>; recommendedAction: string; summaryProvider: string; expiresAt: Date; outcome: Outcome | null; closingReason: string | null;
  recollectMinutes: number | null;
  consent: { scopes: string[]; grantedAt: Date; policyVersion: string } | null;
  checklist: { id: string; label: string; required: boolean; agentOnly: boolean; doneAt: Date | null; doneBy: string | null }[];
  events: { id: number; type: string; toStatus: CaseStatus | null; actorType: string; actorName: string | null; at: Date }[];
  notes: { id: string; body: string; author: string | null; at: Date }[];
  messages: { id: string; author: "agent" | "client"; body: string; at: Date }[];
  transcript: { role: "client" | "assistant"; content: string; at: Date }[] | null;
  feedback: { rating: number; comment: string | null } | null;
}
type FullBase = Omit<CaseFull, "consent" | "checklist" | "events" | "notes" | "messages" | "transcript" | "feedback">;

export async function getCase(staff: Staff, id: string): Promise<CaseFull> {
  const found = await withActor(actorOf(staff), async (tx): Promise<CaseFull | null> => {
    const [row] = await tx.query<FullBase & { conversationId: string | null }>(
      `select ${COLUMNS}, c.details, c.recommended_action as "recommendedAction", c.summary_provider as "summaryProvider", c.expires_at as "expiresAt",
         c.outcome, c.closing_reason as "closingReason", c.recollect_minutes as "recollectMinutes", c.conversation_id as "conversationId" ${FROM} where c.id=$1`, [id]);
    if (!row) return null;
    const { conversationId, ...c } = row;
    const [consent] = await tx.query<NonNullable<CaseFull["consent"]>>(
      `select scopes, granted_at as "grantedAt", policy_version as "policyVersion" from consent_records where case_id=$1 and revoked_at is null`, [id]);
    const checklist = await tx.query<CaseFull["checklist"][number]>(
      `select k.id, k.label, k.required, k.agent_only as "agentOnly", k.done_at as "doneAt", u.full_name as "doneBy"
       from case_checklist_items k left join users u on u.id=k.done_by where k.case_id=$1 order by k.position`, [id]);
    const events = await tx.query<CaseFull["events"][number]>(
      `select e.id::int as id, e.type, e.to_status as "toStatus", e.actor_type as "actorType", u.full_name as "actorName", e.created_at as at
       from case_events e left join users u on u.id=e.actor_id where e.case_id=$1 order by e.id`, [id]);
    const notes = await tx.query<CaseFull["notes"][number]>(
      `select n.id, n.body, u.full_name as author, n.created_at as at from case_notes n left join users u on u.id=n.author_id
       where n.case_id=$1 order by n.created_at desc`, [id]);
    const messages = await tx.query<CaseFull["messages"][number]>("select id, author, body, created_at as at from case_messages where case_id=$1 order by created_at", [id]);
    const transcript = c.transcriptShared && conversationId
      ? await tx.query<NonNullable<CaseFull["transcript"]>[number]>("select role, content, created_at as at from messages where conversation_id=$1 order by id", [conversationId])
      : null;
    const [feedback] = await tx.query<NonNullable<CaseFull["feedback"]>>("select rating, comment from feedback where case_id=$1", [id]);
    return { ...c, consent: consent ?? null, checklist, events, notes, messages, transcript, feedback: feedback ?? null };
  });
  await asSystem(async (tx) => {
    // La page se recharge après chaque action : une seule trace par agent, dossier et tranche de dix minutes.
    const [recent] = await tx.query("select 1 from audit_logs where actor_id=$1 and entity_id=$2 and action='case.view' and success=$3 and at > now() - interval '10 minutes' limit 1", [staff.id, id, !!found]);
    if (!recent) await audit(tx, { actorType: "staff", actorId: staff.id, action: "case.view", entity: "visit_case", entityId: id, pointId: staff.pointId, success: !!found });
  });
  if (!found) throw new AppError("not_found", NOT_FOUND);
  return found;
}

/** Recherche par référence ou jeton de QR code. Chaque tentative est tracée : elle alimente le taux de dossiers retrouvés. */
export async function lookupCase(staff: Staff, by: { reference: string } | { token: string }): Promise<string> {
  const isToken = "token" in by;
  const key = isToken ? sha256(by.token) : normalizeReference(by.reference);
  const column = isToken ? "qr_token_hash" : "reference";
  const [row] = key ? await withActor(actorOf(staff), (tx) => tx.query<{ id: string }>(`select id from visit_cases where ${column}=$1`, [key])) : [];
  await asSystem(async (tx) => {
    const elsewhere = !row && key ? (await tx.query(`select 1 from visit_cases where ${column}=$1`, [key])).length > 0 : false;
    await audit(tx, {
      actorType: "staff", actorId: staff.id, action: "case.lookup", entity: "visit_case", entityId: row?.id ?? null, pointId: staff.pointId,
      success: !!row, metadata: { method: isToken ? "qr" : "reference", existsOutOfScope: elsewhere },
    });
  });
  if (!row) throw new AppError("not_found", "Aucun dossier accessible avec cette référence dans votre point de service.");
  return row.id;
}

interface Facts { status: CaseStatus; arrivedAt: Date | null; assignedTo: string | null }
async function facts(tx: Tx, id: string, lock = false): Promise<Facts> {
  const [c] = await tx.query<Facts>(`select status, arrived_at as "arrivedAt", assigned_to as "assignedTo" from visit_cases where id=$1 ${lock ? "for update" : ""}`, [id]);
  if (!c) throw new AppError("not_found", NOT_FOUND);
  return c;
}

export interface ActionInput { action: CaseAction; message?: string; outcome?: Outcome; reason?: string; recollectMinutes?: number | null }

export async function applyAction(staff: Staff, id: string, input: ActionInput) {
  requirePoint(staff);
  await withActor(actorOf(staff), async (tx) => {
    const c = await facts(tx, id, true);
    const blocked = blockedReason(input.action, c, { userId: staff.id, role: staff.role });
    if (blocked) throw new AppError("conflict", blocked);

    let to: CaseStatus | null = null;
    switch (input.action) {
      case "arrive":
        await tx.query("update visit_cases set arrived_at=now() where id=$1", [id]);
        break;
      case "accept":
        to = "accepted";
        await tx.query("update visit_cases set status='accepted', accepted_at=now(), assigned_to=$2 where id=$1", [id, staff.id]);
        break;
      case "start":
        to = "in_progress";
        await tx.query("update visit_cases set status='in_progress', started_at=now() where id=$1", [id]);
        break;
      case "request_info": {
        const message = input.message?.trim();
        if (!message) throw new AppError("bad_request", "Précisez l'information demandée au client.");
        to = "info_requested";
        await tx.query("update visit_cases set status='info_requested' where id=$1", [id]);
        await tx.query("insert into case_messages (case_id, author, author_id, body) values ($1,'agent',$2,$3)", [id, staff.id, message]);
        break;
      }
      case "resume":
        to = c.arrivedAt ? "in_progress" : "accepted";
        await tx.query("update visit_cases set status=$2::case_status, started_at=case when $3::boolean then coalesce(started_at, now()) end where id=$1", [id, to, !!c.arrivedAt]);
        break;
      case "close": {
        const allowed = closableOutcomes(c.status, !!c.arrivedAt);
        if (!input.outcome || !allowed.includes(input.outcome)) {
          throw new AppError("bad_request", allowed[0] === "no_show" ? "Avant le traitement, seule l'absence du client permet de clôturer." : "Choisissez le résultat de la visite.");
        }
        const reason = input.reason?.trim();
        if (!reason) throw new AppError("bad_request", "Indiquez le motif de clôture.");
        if (input.outcome === "resolved") {
          const [open] = await tx.query<{ n: number }>("select count(*)::int as n from case_checklist_items where case_id=$1 and required and done_at is null", [id]);
          if (open!.n) throw new AppError("conflict", `Vérifications obligatoires à cocher avant de déclarer la demande résolue : ${open!.n}.`);
        }
        to = "closed";
        await tx.query("update visit_cases set status='closed', closed_at=now(), outcome=$2::case_outcome, closing_reason=$3, recollect_minutes=$4 where id=$1",
          [id, input.outcome, redact(reason).text, input.recollectMinutes ?? null]);
      }
    }
    await tx.query("insert into case_events (case_id, type, from_status, to_status, actor_type, actor_id) values ($1,$2,$3,$4,'staff',$5)", [id, input.action, c.status, to, staff.id]);
  });
  await asSystem((tx) => audit(tx, {
    actorType: "staff", actorId: staff.id, action: `case.${input.action}`, entity: "visit_case", entityId: id, pointId: staff.pointId,
    metadata: input.outcome ? { outcome: input.outcome } : {},
  }));
}

export async function setChecklistItem(staff: Staff, caseId: string, itemId: string, done: boolean) {
  requirePoint(staff);
  await withActor(actorOf(staff), async (tx) => {
    const c = await facts(tx, caseId);
    if (c.status !== "in_progress") throw new AppError("conflict", "Commencez le traitement avant de cocher les vérifications.");
    if (c.assignedTo !== staff.id && staff.role !== "supervisor") throw new AppError("conflict", "Ce dossier est pris en charge par un collègue.");
    const rows = await tx.query(
      "update case_checklist_items set done_at=case when $3::boolean then now() end, done_by=case when $3::boolean then $4::uuid end where id=$1 and case_id=$2 returning id",
      [itemId, caseId, done, staff.id]);
    if (!rows.length) throw new AppError("not_found", "Vérification introuvable.");
  });
}

export async function addNote(staff: Staff, caseId: string, body: string) {
  requirePoint(staff);
  await withActor(actorOf(staff), async (tx) => {
    await facts(tx, caseId);
    await tx.query("insert into case_notes (case_id, author_id, body) values ($1,$2,$3)", [caseId, staff.id, redact(body.trim()).text]);
  });
}

/** Visite sans dossier préparé : indispensable pour disposer d'un groupe de comparaison pendant un pilote. */
export async function createWalkIn(staff: Staff, service: DomainCode, summary: string): Promise<string> {
  requirePoint(staff);
  return asSystem(async (tx) => {
    const [row] = await tx.query<{ id: string }>(
      `insert into visit_cases (reference, qr_token_hash, origin, service_point_id, service_code, summary, summary_provider, recommended_action, priority_reason,
         status, assigned_to, arrived_at, accepted_at, expires_at, data_origin)
       values ($1,$2,'walk_in',$3,$4,$5,'agent',$6,'Visite enregistrée au guichet.','accepted',$7,now(),now(), now() + $8::int * interval '1 day', $9) returning id`,
      [newReference(), sha256(randomToken()), staff.pointId, service, redact(summary.trim()).text, DOMAINS[service].recommendedAction, staff.id, config.caseExpiryDays, liveOrigin]);
    await insertChecklist(tx, row!.id, service);
    await tx.query("insert into case_events (case_id, type, to_status, actor_type, actor_id) values ($1,'walk_in','accepted','staff',$2)", [row!.id, staff.id]);
    await audit(tx, { actorType: "staff", actorId: staff.id, action: "case.walk_in", entity: "visit_case", entityId: row!.id, pointId: staff.pointId });
    return row!.id;
  });
}
