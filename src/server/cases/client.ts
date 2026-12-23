import QRCode from "qrcode";
import { runAi } from "../ai";
import { config, liveOrigin } from "../config";
import { getConversation, guideSteps, loadState, type ConversationView, type MessagePayload } from "../conversation/service";
import { newReference, qrToken, sha256 } from "../crypto";
import { asSystem, withActor, type Tx } from "../db";
import { AppError } from "../errors";
import { getPoint, type PointView } from "../locations/service";
import { getValidatedDocument } from "../rag/search";
import { audit } from "../security/audit";
import { redact } from "../security/redact";
import { COPY } from "../workflow/copy";
import { DOMAINS, type DomainCode } from "../workflow/definitions";
import { buildCaseContent } from "./content";
import { eraseConversation, scrubCase } from "./erase";
import type { CaseStatus } from "./status";

const asClient = (clientKey: string) => ({ kind: "client", clientKey }) as const;
const FINAL: CaseStatus[] = ["closed", "cancelled", "expired"];

/** Le client vient de choisir son point, après avoir été prévenu que ce choix envoie sa demande : le dossier part. */
export async function submitIfReady(clientKey: string, conv: ConversationView): Promise<ConversationView> {
  if (conv.stage !== "review") return conv;
  await createCase(clientKey, conv.id, { transcript: false });
  return getConversation(clientKey, conv.id);
}

/** Crée le dossier. L'accord enregistré est le choix du point par le client ; l'historique n'est pas partagé par défaut. */
export async function createCase(clientKey: string, conversationId: string, consent: { transcript: boolean }): Promise<string> {
  const conv = await loadState(clientKey, conversationId); // RLS : uniquement sa propre conversation
  const [existing] = await withActor(asClient(clientKey), (tx) =>
    tx.query<{ id: string }>("select id from visit_cases where conversation_id=$1 and status not in ('cancelled','expired')", [conversationId]));
  if (existing) return existing.id;
  if (conv.state.stage !== "review" || !conv.state.pointId) throw new AppError("conflict", "Choisissez d'abord un point de service.");
  const point = await getPoint(conv.state.pointId);
  if (!point?.acceptsCases) throw new AppError("conflict", "Ce point de service n'est plus disponible. Choisissez-en un autre.");

  const code = conv.state.domain ?? "other";
  // L'agent lit le dossier en français, quelle que soit la langue de la conversation.
  const explained = await Promise.all(conv.state.explained.map(async (e) => ({ ...e, title: (await getValidatedDocument(e.slug, "fr"))?.title ?? e.title })));
  const content = buildCaseContent({ ...conv.state, explained }, "fr", await guideSteps(conv.state, "fr"));
  const serviceLabel = await asSystem(async (tx) => (await tx.query<{ l: string }>("select label_fr as l from service_catalog where code=$1", [code]))[0]!.l);
  const summary = await runAi((p) => p.summarize({ serviceLabel, content }), (v) => v);

  return asSystem(async (tx) => {
    const id = (await tx.query<{ id: string }>("select gen_random_uuid() as id"))[0]!.id;
    const inserted = await tx.query(
      `insert into visit_cases (id, reference, qr_token_hash, conversation_id, client_key, service_point_id, service_code, locale, summary, summary_provider,
         details, recommended_action, priority, priority_reason, expires_at, data_origin)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14, now() + $15::int * interval '1 day', $16)
       on conflict do nothing returning id`,
      [id, newReference(), sha256(qrToken(id)), conversationId, clientKey, point.id, code, conv.locale, summary.value, summary.provider,
        JSON.stringify(content.details), content.recommendedAction, content.priority, content.priorityReason, config.caseExpiryDays, liveOrigin]);
    if (!inserted.length) throw new AppError("conflict", "Ce dossier est déjà en cours de création.");
    await insertChecklist(tx, id, code);
    const scopes = consent.transcript ? ["summary", "transcript"] : ["summary"];
    await tx.query("insert into consent_records (case_id, scopes, policy_version, locale) values ($1,$2::text[],$3,$4)", [id, scopes, config.consentPolicyVersion, conv.locale]);
    await tx.query("insert into case_events (case_id, type, to_status, actor_type) values ($1,'submitted','submitted','client')", [id]);
    await tx.query(`update conversations set state = jsonb_set(state, '{stage}', '"submitted"'), last_active_at = clock_timestamp() where id=$1`, [conversationId]);
    await tx.query("insert into messages (conversation_id, role, content, payload, provider) values ($1,'assistant',$2,$3::jsonb,'workflow')",
      [conversationId, COPY.submitted[conv.locale], JSON.stringify({ panel: { type: "done", caseId: id } } satisfies MessagePayload)]);
    await audit(tx, { actorType: "client", action: "case.create", entity: "visit_case", entityId: id, pointId: point.id, metadata: { scopes, service: code } });
    return id;
  });
}

export async function insertChecklist(tx: Tx, caseId: string, code: DomainCode) {
  for (const [i, c] of DOMAINS[code].checklist.entries()) {
    await tx.query("insert into case_checklist_items (case_id, position, label, required, agent_only) values ($1,$2,$3,$4,$5)", [caseId, i, c.label, c.required, c.agentOnly]);
  }
}

/** Reçu du client : de quoi se présenter au guichet. Le dossier lui-même reste à l'agence. */
export interface ClientReceipt {
  id: string; reference: string; status: CaseStatus; expiresAt: Date; point: PointView | null; consentActive: boolean; rated: boolean;
}

export async function getReceipt(clientKey: string, id: string): Promise<ClientReceipt> {
  const c = await withActor(asClient(clientKey), async (tx) => (await tx.query<Omit<ClientReceipt, "point"> & { pointId: string }>(
    `select c.id, c.reference, case when c.status not in ('closed','cancelled','expired') and c.expires_at <= now() then 'expired' else c.status::text end as status,
       c.expires_at as "expiresAt", c.service_point_id as "pointId",
       exists (select 1 from consent_records r where r.case_id=c.id and r.revoked_at is null) as "consentActive",
       exists (select 1 from feedback f where f.case_id=c.id) as rated
     from visit_cases c where c.id=$1`, [id]))[0]);
  if (!c) throw new AppError("not_found", "Demande introuvable.");
  const { pointId, ...receipt } = c;
  return { ...receipt, point: await getPoint(pointId) };
}

/** Le QR code ne contient qu'une adresse et un jeton aléatoire : aucun nom, numéro ou motif. */
export const caseQrSvg = (caseId: string, baseUrl: string) =>
  QRCode.toString(`${baseUrl}/q/${qrToken(caseId)}`, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#1f2328", light: "#ffffff" } });

export const normalizeReference = (s: string) => {
  const raw = s.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^ASA(?=.{8}$)/, "");
  return raw.length === 8 ? `ASA-${raw.slice(0, 4)}-${raw.slice(4)}` : null;
};

async function ownedCase(clientKey: string, id: string) {
  const [c] = await withActor(asClient(clientKey), (tx) =>
    tx.query<{ status: CaseStatus; pointId: string; conversationId: string | null }>(
      `select status, service_point_id as "pointId", conversation_id as "conversationId" from visit_cases where id=$1`, [id]));
  if (!c) throw new AppError("not_found", "Dossier introuvable.");
  return c;
}

export async function leaveFeedback(clientKey: string, id: string, rating: number, comment: string | null) {
  const c = await ownedCase(clientKey, id);
  if (c.status !== "closed") throw new AppError("conflict", "Vous pourrez donner votre avis une fois le dossier clôturé.");
  await withActor(asClient(clientKey), async (tx) => {
    const [done] = await tx.query("select 1 from feedback where case_id=$1", [id]);
    if (done) throw new AppError("conflict", "Vous avez déjà donné votre avis. Merci !");
    await tx.query("insert into feedback (case_id, rating, comment) values ($1,$2,$3)", [id, rating, comment ? redact(comment).text : null]);
  });
}

async function revoke(tx: Tx, id: string, c: { status: CaseStatus; pointId: string }, action: string) {
  await tx.query("update consent_records set revoked_at=now() where case_id=$1 and revoked_at is null", [id]);
  if (!FINAL.includes(c.status)) {
    await tx.query("update visit_cases set status='cancelled' where id=$1", [id]);
    await tx.query("insert into case_events (case_id, type, from_status, to_status, actor_type) values ($1,'consent_revoked',$2,'cancelled','client')", [id, c.status]);
  }
  await scrubCase(tx, id);
  await audit(tx, { actorType: "client", action, entity: "visit_case", entityId: id, pointId: c.pointId });
}

/** Retrait du consentement : l'agence perd l'accès immédiatement (politique RLS) et le contenu transmis est effacé. */
export async function withdrawConsent(clientKey: string, id: string) {
  const c = await ownedCase(clientKey, id);
  await asSystem((tx) => revoke(tx, id, c, "consent.revoke"));
}

/** Suppression complète : contenu du dossier et conversation d'origine. */
export async function eraseClientData(clientKey: string, id: string) {
  const c = await ownedCase(clientKey, id);
  await asSystem(async (tx) => {
    await revoke(tx, id, c, "client.erase");
    if (c.conversationId) await eraseConversation(tx, c.conversationId);
    await tx.query("update visit_cases set client_key='efface', conversation_id=null where id=$1", [id]);
  });
}
