import type { Tx } from "..";
import { localProvider } from "../../ai/local-provider";
import { buildCaseContent } from "../../cases/content";
import { insertChecklist } from "../../cases/client";
import type { CaseStatus, Outcome } from "../../cases/status";
import { config } from "../../config";
import { hashPassword, newReference, qrToken, sha256 } from "../../crypto";
import { localDate } from "../../locations/hours";
import { saveDocument, setDocumentStatus } from "../../rag/documents";
import { COPY } from "../../workflow/copy";
import { DOMAINS, type DomainCode } from "../../workflow/definitions";
import { initialState, type ConvState } from "../../workflow/engine";
import { CATALOG, DEMO_PASSWORD, DEMO_USERS, POINTS, type SeedPoint } from "./data";
import { UNPUBLISHED_DOCS, VALIDATED_DOCS } from "./documents";

const MIN = 60_000;
const DAY = 86_400_000;

/** Tirage reproductible : le jeu fictif est identique à chaque réinitialisation. */
function prng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export async function seedIfEmpty(tx: Tx) {
  const [row] = await tx.query<{ n: number }>("select count(*)::int as n from users");
  if (row!.n === 0) await seed(tx);
}

/** Remet la démonstration à zéro. Ne fonctionne qu'en mode démonstration. */
export async function resetDemo(tx: Tx) {
  if (!config.demoMode) throw new Error("Réinitialisation interdite hors mode démonstration.");
  const [real] = await tx.query<{ n: number }>("select count(*)::int as n from visit_cases where data_origin='real'");
  if (real!.n) throw new Error("Des données réelles sont présentes : réinitialisation refusée.");
  await tx.exec(`truncate audit_logs, rate_limits, feedback, consent_records, case_messages, case_notes, case_events, case_checklist_items,
    visit_cases, messages, conversations, knowledge_chunks, knowledge_documents, staff_sessions, users,
    service_point_services, service_exceptions, service_hours, service_points, service_catalog restart identity cascade`);
  await seed(tx);
}

export async function insertCatalog(tx: Tx) {
  for (const [i, [code, fr, ha]] of CATALOG.entries()) {
    await tx.query("insert into service_catalog (code, label_fr, label_ha, position) values ($1,$2,$3,$4)", [code, fr, ha, i]);
  }
}

export async function insertPoint(tx: Tx, p: SeedPoint, origin: "seed" | "real"): Promise<string> {
  const verified = p.verifiedDaysAgo === null ? null : localDate(new Date(Date.now() - p.verifiedDaysAgo * DAY));
  const [row] = await tx.query<{ id: string }>(
    `insert into service_points (code,name,kind,capabilities_confirmed,city,district,address,lat,lng,phone,hours_status,hours_source,hours_verified_at,data_origin,usual_closes)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning id`,
    [p.code, p.name, p.kind, p.confirmed, p.city, p.district, p.address, p.lat, p.lng, p.phone ?? null, p.status, p.source ?? null, verified, origin, p.usualCloses ?? null]);
  const id = row!.id;
  for (const h of p.hours) for (const d of h.days) await tx.query("insert into service_hours (service_point_id,weekday,opens,closes) values ($1,$2,$3,$4)", [id, d, h.opens, h.closes]);
  for (const s of p.services) await tx.query("insert into service_point_services (service_point_id,service_code) values ($1,$2)", [id, s]);
  if (p.exception) {
    await tx.query("insert into service_exceptions (service_point_id,on_date,is_closed,reason,is_confirmed) values ($1,$2,true,$3,$4)",
      [id, localDate(new Date(Date.now() + p.exception.inDays * DAY)), p.exception.reason, p.exception.confirmed]);
  }
  return id;
}

async function seed(tx: Tx) {
  await insertCatalog(tx);
  const pointIds: Record<string, string> = {};
  for (const p of POINTS) {
    pointIds[p.code] = await insertPoint(tx, { phone: p.confirmed ? "Numéro fictif 00 00 00 00" : undefined, source: p.status === "unknown" ? undefined : "Donnée fictive de démonstration", ...p }, "seed");
  }

  const userIds: Record<string, string> = {};
  const hash = await hashPassword(DEMO_PASSWORD);
  for (const u of DEMO_USERS) {
    const [row] = await tx.query<{ id: string }>("insert into users (email,full_name,password_hash,role,service_point_id) values ($1,$2,$3,$4,$5) returning id",
      [u.email, u.name, hash, u.role, u.point ? pointIds[u.point] : null]);
    userIds[u.email] = row!.id;
  }
  await tx.query("update users set is_platform = true where role = 'admin'");
  const admin = userIds["admin@demo.local"]!;

  for (const d of VALIDATED_DOCS) {
    const { id, flags } = await saveDocument(tx, d, undefined, "seed");
    if (flags.length) throw new Error(`Document de démonstration suspect : ${d.slug} (${flags.join(", ")})`);
    await setDocumentStatus(tx, id, "validated", admin);
  }
  for (const d of UNPUBLISHED_DOCS) await saveDocument(tx, d, undefined, "seed");

  await seedCases(tx, pointIds, userIds);
}

const SLOTS: Partial<Record<DomainCode, { slots: Record<string, string>; words: string }[]>> = {
  sim_identification: [
    { slots: { acquisition: "street", id_requested: "no", line_works: "yes", has_id: "yes" }, words: "J'ai acheté ma SIM dans la rue et je pense qu'elle est au nom du vendeur." },
    { slots: { acquisition: "relative", id_requested: "unsure", line_works: "yes", has_id: "yes" }, words: "C'est mon cousin qui m'a donné cette SIM, je voudrais la mettre à mon nom." },
    { slots: { acquisition: "street", id_requested: "no", line_works: "partly", has_id: "yes" }, words: "La puce achetée au marché coupe souvent, je veux vérifier à qui elle est." },
  ],
  airtel_money: [
    { slots: { money_issue: "wrong_number", money_when: "week" }, words: "J'ai envoyé de l'argent à un mauvais numéro." },
    { slots: { money_issue: "fraud", fraud_harm: "yes", money_when: "today" }, words: "Quelqu'un m'a appelé pour mon compte et je lui ai envoyé de l'argent." },
    { slots: { money_issue: "pending", money_when: "today" }, words: "Mon transfert n'est pas arrivé." },
  ],
  bundles_recharge: [{ slots: { bundle_issue: "missing" }, words: "Ma recharge n'est pas arrivée." }],
  sim_lost: [{ slots: { lost_issue: "stolen", lost_money: "yes" }, words: "On m'a volé mon téléphone avec ma carte SIM." }],
  esim: [{ slots: { esim_compatible: "yes" }, words: "Je veux passer à l'eSIM." }],
  connectivity: [{ slots: { symptom: "no_data" }, words: "Internet ne marche plus depuis hier." }],
};
const MIX: DomainCode[] = ["sim_identification", "sim_identification", "sim_identification", "airtel_money", "airtel_money", "connectivity", "bundles_recharge", "esim", "sim_lost"];

interface Plan {
  point: string; agent: string; domain: DomainCode; variant: number; status: CaseStatus; submitted: number; walkIn: boolean;
  arrived?: number; accepted?: number; started?: number; closed?: number; outcome?: Outcome; infoRequested?: boolean; recollect?: number; rating?: number; transcript: boolean;
}

async function seedCases(tx: Tx, points: Record<string, string>, users: Record<string, string>) {
  const r = prng(20261217);
  const now = Date.now();
  const desks = [["DEMO-PLT", "agent.plateau@demo.local"], ["DEMO-PLT", "agent2.plateau@demo.local"], ["DEMO-GMA", "agent.marche@demo.local"], ["DEMO-YAN", "agent.yantala@demo.local"]] as const;
  const plans: Plan[] = [];

  // Historique clôturé. Durées tirées de la MÊME loi avec ou sans dossier préparé : le jeu fictif ne suggère aucun gain.
  for (let i = 0; i < 46; i++) {
    const [point, agent] = desks[Math.floor(r() * desks.length)]!;
    const walkIn = r() < 0.35;
    const day = new Date(now - (1 + Math.floor(r() * 13)) * DAY).setUTCHours(7 + Math.floor(r() * 9), Math.floor(r() * 60), 0, 0);
    const arrived = day;
    const started = arrived + (4 + r() * 18) * MIN;
    const x = r();
    plans.push({
      point, agent, domain: MIX[Math.floor(r() * MIX.length)]!, variant: Math.floor(r() * 3), status: "closed", walkIn,
      submitted: walkIn ? arrived : arrived - (40 + r() * 900) * MIN, arrived, accepted: arrived + 1.5 * MIN, started, closed: started + (6 + r() * 20) * MIN,
      outcome: x < 0.7 ? "resolved" : x < 0.82 ? "partially_resolved" : x < 0.93 ? "escalated" : "not_resolved",
      infoRequested: r() < 0.15, recollect: Math.floor(r() * 6), ...(r() < 0.55 && !walkIn ? { rating: 3 + Math.floor(r() * 3) } : {}), transcript: r() < 0.6,
    });
  }
  // File active
  const open = (p: Partial<Plan> & Pick<Plan, "point" | "agent" | "domain" | "status"> & { ago: number }): Plan =>
    ({ variant: 0, walkIn: false, transcript: true, submitted: now - p.ago * MIN, ...p });
  const [P1, P2, GM, YA] = desks.map((d) => d[1]) as [string, string, string, string];
  plans.push(
    open({ point: "DEMO-PLT", agent: P1, domain: "airtel_money", variant: 1, status: "submitted", ago: 22 }),
    open({ point: "DEMO-PLT", agent: P1, domain: "sim_identification", variant: 2, status: "submitted", ago: 95, arrived: now - 6 * MIN }),
    open({ point: "DEMO-PLT", agent: P1, domain: "sim_identification", variant: 1, status: "submitted", ago: 190, transcript: false }),
    open({ point: "DEMO-PLT", agent: P1, domain: "esim", status: "accepted", ago: 260, accepted: now - 30 * MIN }),
    open({ point: "DEMO-PLT", agent: P2, domain: "connectivity", status: "in_progress", ago: 320, arrived: now - 25 * MIN, accepted: now - 20 * MIN, started: now - 12 * MIN }),
    open({ point: "DEMO-PLT", agent: P1, domain: "bundles_recharge", status: "info_requested", ago: 1500, accepted: now - 1300 * MIN, infoRequested: true }),
    open({ point: "DEMO-GMA", agent: GM, domain: "airtel_money", variant: 2, status: "submitted", ago: 48 }),
    open({ point: "DEMO-GMA", agent: GM, domain: "sim_identification", variant: 0, status: "in_progress", ago: 140, arrived: now - 18 * MIN, accepted: now - 15 * MIN, started: now - 9 * MIN }),
    open({ point: "DEMO-YAN", agent: YA, domain: "sim_identification", variant: 0, status: "submitted", ago: 70 }),
  );

  for (const p of plans) await insertPlan(tx, p, points[p.point]!, users[p.agent]!);

  // Conversations restées sans transfert : nécessaires au calcul du taux de transfert.
  for (let i = 0; i < 24; i++) {
    const at = new Date(now - r() * 13 * DAY);
    await tx.query("insert into conversations (client_key, state, intent, data_origin, started_at, last_active_at) values ($1,'{}',$2,'seed',$3,$3)",
      [sha256(`fictif-${i}`), MIX[Math.floor(r() * MIX.length)], at]);
  }
  for (let i = 0; i < 38; i++) {
    const found = r() < 0.92;
    const [point, agent] = desks[Math.floor(r() * desks.length)]!;
    await tx.query(`insert into audit_logs (at, actor_type, actor_id, action, entity, service_point_id, success, metadata) values ($1,'staff',$2,'case.lookup','visit_case',$3,$4,$5::jsonb)`,
      [new Date(now - (1 + r() * 12) * DAY), users[agent], points[point], found, JSON.stringify({ method: r() < 0.6 ? "qr" : "reference", origin: "seed" })]);
  }
}

async function insertPlan(tx: Tx, p: Plan, pointId: string, agentId: string) {
  const at = (t?: number) => (t === undefined ? null : new Date(t));
  const variants = SLOTS[p.domain] ?? [{ slots: {}, words: "Je voudrais un renseignement." }];
  const v = variants[p.variant % variants.length]!;
  const d = DOMAINS[p.domain];
  const state: ConvState = {
    ...initialState(), stage: "submitted", domain: p.domain, slots: v.slots, statements: [v.words], asked: d.questions.filter((q) => q.id in v.slots).map((q) => q.id), pointId,
    explained: VALIDATED_DOCS.filter((x) => x.locale === "fr" && (x.slug === d.advise(v.slots).doc || x.slug === d.guideSlug)).map((x) => ({ slug: x.slug, title: x.title })),
    steps: d.guideSlug ? [{ index: 0, result: "unresolved" }, { index: 1, result: "unresolved" }] : [],
  };
  const guide = VALIDATED_DOCS.find((x) => x.slug === d.guideSlug && x.locale === "fr")?.content.split("\n\n") ?? [];
  const content = buildCaseContent(state, "fr", guide);
  const label = CATALOG.find(([c]) => c === p.domain)![1];
  const { id } = (await tx.query<{ id: string }>("select gen_random_uuid() as id"))[0]!;
  const clientKey = sha256(`fictif-${id}`);

  let conversationId: string | null = null;
  if (!p.walkIn) {
    const startedAt = new Date(p.submitted - 6 * MIN);
    conversationId = (await tx.query<{ id: string }>(
      "insert into conversations (client_key, state, intent, data_origin, started_at, last_active_at) values ($1,$2::jsonb,$3,'seed',$4,$5) returning id",
      [clientKey, JSON.stringify(state), p.domain, startedAt, at(p.submitted)]))[0]!.id;
    const lines: [string, string][] = [["assistant", COPY.greeting.fr], ["client", v.words], ["assistant", d.ack.fr]];
    for (const q of d.questions) {
      const o = q.options.find((x) => x.value === v.slots[q.id]);
      if (o) lines.push(["assistant", q.text.fr], ["client", o.label.fr]);
    }
    if (d.caveat) lines.push(["assistant", d.caveat.fr]);
    const place = (await tx.query<{ district: string; name: string }>("select district, name from service_points where id=$1", [pointId]))[0]!;
    lines.push(["assistant", COPY.askArea.fr], ["client", place.district], ["assistant", `Voici les points les plus proches de ${place.district} qui peuvent traiter votre demande. Lequel vous convient ?`], ["client", place.name]);
    for (const [i, [role, text]] of lines.entries()) {
      await tx.query("insert into messages (conversation_id, role, content, provider, created_at) values ($1,$2,$3,$4,$5)",
        [conversationId, role, text, role === "assistant" ? "seed" : null, new Date(startedAt.getTime() + i * 20_000)]);
    }
  }

  await tx.query(
    `insert into visit_cases (id, reference, qr_token_hash, conversation_id, client_key, origin, service_point_id, service_code, summary, details, recommended_action,
       priority, priority_reason, status, assigned_to, submitted_at, arrived_at, accepted_at, started_at, closed_at, outcome, closing_reason, recollect_minutes, expires_at, data_origin)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23, now() + interval '30 days','seed')`,
    [id, newReference(), sha256(qrToken(id)), conversationId, p.walkIn ? null : clientKey, p.walkIn ? "walk_in" : "prepared", pointId, p.domain,
      p.walkIn ? `${label}. Visite sans dossier préparé (fictive).` : await localProvider.summarize({ serviceLabel: label, content }),
      JSON.stringify(p.walkIn ? {} : content.details), content.recommendedAction, p.walkIn ? "normal" : content.priority,
      p.walkIn ? "Visite enregistrée au guichet." : content.priorityReason, p.status, p.status === "submitted" ? null : agentId,
      at(p.submitted), at(p.arrived), at(p.accepted), at(p.started), at(p.closed), p.outcome ?? null, p.closed ? "Clôture fictive de démonstration." : null, p.recollect ?? null]);

  await insertChecklist(tx, id, p.domain);
  if (p.outcome === "resolved") await tx.query("update case_checklist_items set done_at=$2, done_by=$3 where case_id=$1", [id, at(p.closed), agentId]);
  if (!p.walkIn) {
    await tx.query("insert into consent_records (case_id, scopes, policy_version, locale, granted_at) values ($1,$2::text[],$3,'fr',$4)",
      [id, p.transcript ? ["summary", "transcript"] : ["summary"], config.consentPolicyVersion, at(p.submitted)]);
  }
  const event = (type: string, to: CaseStatus | null, t: number | undefined, staff = true) => t === undefined ? Promise.resolve([]) :
    tx.query("insert into case_events (case_id, type, to_status, actor_type, actor_id, created_at) values ($1,$2,$3,$4,$5,$6)", [id, type, to, staff ? "staff" : "client", staff ? agentId : null, at(t)]);
  if (p.walkIn) await event("walk_in", "accepted", p.submitted);
  else await event("submitted", "submitted", p.submitted, false);
  if (!p.walkIn) await event("arrive", null, p.arrived);
  if (!p.walkIn) await event("accept", "accepted", p.accepted);
  if (p.infoRequested) {
    const t = p.accepted! + MIN;
    await event("request_info", "info_requested", t);
    await tx.query("insert into case_messages (case_id, author, author_id, body, created_at) values ($1,'agent',$2,$3,$4)",
      [id, agentId, "Pouvez-vous apporter le ticket ou le message de confirmation ?", at(t)]);
  }
  await event("start", "in_progress", p.started);
  await event("close", "closed", p.closed);
  if (p.rating) await tx.query("insert into feedback (case_id, rating, created_at) values ($1,$2,$3)", [id, p.rating, at(p.closed! + 30 * MIN)]);
}
