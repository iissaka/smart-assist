import type { Locale } from "@/i18n/locales";
import { providerName, runAi } from "../ai";
import { answerFromFiles, companyReply, greeting } from "../companies/chat";
import { AIRTEL, companyById, type Company } from "../companies/service";
import { liveOrigin } from "../config";
import { eraseConversation } from "../cases/erase";
import { asSystem, withActor } from "../db";
import { AppError } from "../errors";
import type { LatLng } from "../locations/geo";
import { placeByName, placeNear } from "../locations/places";
import { closestPoints, getPoint, type PointView } from "../locations/service";
import { splitParagraphs } from "../rag/documents";
import { getValidatedDocument, MIN_SCORE, searchKnowledge, type Passage } from "../rag/search";
import { redact } from "../security/redact";
import { COPY, nearbyText, REPLIES } from "../workflow/copy";
import { DOMAINS, DOMAIN_CODES, type DomainCode } from "../workflow/definitions";
import {
  advance, initialState, labelForOption, pendingQuestion, type ActionName, type ConvState, type Directive, type EngineInput, type Nearby,
} from "../workflow/engine";

export type TurnInput =
  | { type: "text"; text: string }
  | { type: "option"; value: string }
  | { type: "action"; action: ActionName; value?: string }
  | { type: "point"; pointId: string }
  /** Position partagée par le téléphone : sert au calcul, n'est jamais enregistrée. */
  | { type: "position"; lat: number; lng: number; accuracy?: number };

/** Position en direct du navigateur, jointe à chaque message quand le client l'a autorisée. */
export interface Here { lat: number; lng: number; accuracy?: number }

export interface Reply { label: string; input: TurnInput; primary?: boolean }
export interface MessagePayload {
  replies?: Reply[];
  sources?: { title: string; source: string; validatedAt: string }[];
  panel?:
    | { type: "area" }
    /** Seuls les identifiants et le quartier sont enregistrés. Les points sont relus à chaque affichage, pour des horaires à jour. */
    | { type: "points"; pointIds: string[]; place: string | null; shared: boolean; service: DomainCode | null; points?: PointView[]; origin?: LatLng | null }
    | { type: "done"; caseId: string };
  step?: { index: number; total: number };
  /** Le chat n'a pas trouvé : le client peut laisser son numéro pour être rappelé (chats d'entreprise). */
  callback?: boolean;
}
export interface MessageView { id: number; role: "client" | "assistant"; content: string; payload: MessagePayload; provider: string | null; createdAt: Date }
export interface ConversationView {
  id: string; locale: Locale; stage: ConvState["stage"]; messages: MessageView[];
}
/** Une ligne de l'historique du client. */
export interface ConversationItem { id: string; title: string; at: Date }

interface Row { id: string; locale: Locale; state: Partial<ConvState>; version: string; companyId: string }
/** Netteté exigée pour qu'un fichier passe avant le parcours guidé. */
const CLEAR = 0.68;
const client = (clientKey: string) => ({ kind: "client", clientKey }) as const;

export async function loadState(clientKey: string, id: string) {
  return withActor(client(clientKey), async (tx) => {
    const [row] = await tx.query<Row>(`select id, locale, state, last_active_at::text as version, company_id as "companyId" from conversations where id=$1 and erased_at is null`, [id]);
    if (!row) throw new AppError("not_found", "Conversation introuvable.");
    const messages = await tx.query<MessageView>(
      `select id::int as id, role, content, payload, provider, created_at as "createdAt" from messages where conversation_id=$1 order by messages.id`, [id]);
    return { ...row, state: { ...initialState(), ...row.state }, messages };
  });
}

async function withPoints(m: MessageView): Promise<MessageView> {
  const panel = m.payload.panel;
  if (panel?.type !== "points") return m;
  const points = (await Promise.all(panel.pointIds.map((id) => getPoint(id)))).filter((p) => p !== null);
  return { ...m, payload: { ...m.payload, panel: { ...panel, points, origin: panel.place ? placeByName(panel.place) : null } } };
}

export async function getConversation(clientKey: string, id: string): Promise<ConversationView> {
  const c = await loadState(clientKey, id);
  return { id: c.id, locale: c.locale, stage: c.state.stage, messages: await Promise.all(c.messages.map(withPoints)) };
}

/** Conversations de ce navigateur avec cette entreprise, de la plus récente à la plus ancienne. */
export const listConversations = (clientKey: string, companyId: string) => withActor(client(clientKey), (tx) => tx.query<ConversationItem>(
  `select c.id, c.last_active_at as at, left(m.content, 90) as title from conversations c
   join lateral (select content from messages where conversation_id = c.id and role = 'client' order by id limit 1) m on true
   where c.company_id = $1 and c.erased_at is null order by c.last_active_at desc limit 60`, [companyId]));

/** Efface une conversation de l'historique. Une demande déjà envoyée à une agence se retire depuis son reçu. */
export async function forgetConversation(clientKey: string, id: string) {
  await loadState(clientKey, id); // vérifie qu'elle appartient à ce client
  await asSystem((tx) => eraseConversation(tx, id));
}

export async function startConversation(clientKey: string, locale: Locale, company?: Company, isTest = false): Promise<ConversationView> {
  const custom = company?.engine === "standard" ? await greeting(company) : null;
  const id = await withActor(client(clientKey), async (tx) => {
    const [row] = await tx.query<{ id: string }>(
      "insert into conversations (client_key, locale, state, data_origin, company_id, is_test) values ($1,$2,$3::jsonb,$4,$5,$6) returning id",
      [clientKey, locale, JSON.stringify(initialState()), liveOrigin, company?.id ?? AIRTEL, isTest]);
    await tx.query("insert into messages (conversation_id, role, content, payload, provider) values ($1,'assistant',$2,$3::jsonb,'workflow')",
      [row!.id, custom?.text ?? COPY.greeting[locale], JSON.stringify(custom?.payload ?? ({ replies: domainReplies(locale) } satisfies MessagePayload))]);
    return row!.id;
  });
  return getConversation(clientKey, id);
}

const TOPIC_LABELS: Record<DomainCode, Record<Locale, string>> = {
  sim_identification: { fr: "Identification de ma SIM", ha: "Rajistar katin SIM" },
  sim_lost: { fr: "SIM perdue, volée ou bloquée", ha: "SIM ya ɓace ko an kulle" },
  airtel_money: { fr: "Airtel Money", ha: "Airtel Money" },
  bundles_recharge: { fr: "Forfaits et recharges", ha: "Kunshi da saka kati" },
  esim: { fr: "eSIM", ha: "eSIM" },
  connectivity: { fr: "Réseau ou Internet", ha: "Sadarwa ko intanet" },
  products_info: { fr: "Produits et services", ha: "Kayayyaki da hidimomi" },
  other: { fr: "Autre chose", ha: "Wani abu dabam" },
};
const domainReplies = (locale: Locale): Reply[] =>
  DOMAIN_CODES.map((d) => ({ label: TOPIC_LABELS[d][locale], input: { type: "action", action: "choose_domain", value: d } }));

const ACTION_LABELS: Partial<Record<ActionName, Record<Locale, string>>> = {
  start_visit: REPLIES.seeAgent, decline_visit: REPLIES.notNow, helped: REPLIES.helped, simplify: REPLIES.simpler,
  step_solved: REPLIES.stepSolved, step_next: REPLIES.stepNext, step_skip: REPLIES.stepSkip,
  back_to_points: { fr: "Choisir un autre point", ha: "Zaɓi wani wuri" },
};

type Draft = { content: string; payload: MessagePayload; provider: string };
const sourceOf = (p: Passage) => ({ title: p.title, source: p.source, validatedAt: p.validatedAt });

export async function handleTurn(clientKey: string, id: string, input: TurnInput, here: Here | null = null): Promise<ConversationView> {
  const conv = await loadState(clientKey, id);
  const company = await companyById(conv.companyId);
  if (company.engine === "standard") return companyTurn(clientKey, conv, company, input);
  let locale = conv.locale;
  let engineInput: EngineInput;
  let shown: string;
  let redactedKinds: string[] = [];
  /** Ce que l'IA a compris d'une demande libre : sert à repérer les phrases à lui apprendre. */
  let heard: { label: string; p: number } | null = null;

  if (input.type === "text") {
    const r = redact(input.text.trim());
    shown = r.text;
    redactedKinds = r.kinds;
    const { value: nlu } = await runAi((p) => p.understand(r.text, locale));
    if (nlu.locale) locale = nlu.locale;
    if (conv.state.stage === "open" || conv.state.stage === "followup") heard = { label: nlu.label, p: nlu.confidence };
    engineInput = { type: "text", text: r.text, nlu };
  } else if (input.type === "point") {
    const point = await getPoint(input.pointId);
    if (!point?.acceptsCases) throw new AppError("bad_request", "Ce point de service ne peut pas recevoir de dossier.");
    shown = point.name;
    engineInput = input;
  } else if (input.type === "position") {
    shown = locale === "ha" ? "Na raba wurina" : "J'ai partagé ma position";
    engineInput = { type: "position", at: { lat: input.lat, lng: input.lng }, accuracy: input.accuracy ?? null };
  } else if (input.type === "option") {
    const label = labelForOption(conv.state, input.value, locale);
    if (!label) throw new AppError("conflict", "Cette réponse ne correspond plus à la question en cours.");
    shown = label;
    engineInput = input;
  } else {
    shown = input.action === "choose_domain"
      ? (TOPIC_LABELS[input.value as DomainCode]?.[locale] ?? "…")
      : (ACTION_LABELS[input.action]?.[locale] ?? "…");
    engineInput = input;
  }

  // Un fichier déposé par l'administration répond en premier, si la question y trouve une réponse nette.
  const own = engineInput.type === "text" && engineInput.nlu.isQuestion && !redactedKinds.length && (conv.state.stage === "open" || conv.state.stage === "followup")
    ? await answerFromFiles(company, engineInput.text, [], CLEAR) : null;
  if (own) heard = null;
  const step = own ? { state: { ...conv.state, stage: "followup" as const }, directives: [{ kind: "ask_if_helped" } as Directive] } : advance(conv.state, engineInput);
  const state: ConvState = { ...step.state };
  const drafts: Draft[] = [];
  const say = (content: string, payload: MessagePayload = {}, provider = "workflow") => void drafts.push({ content, payload, provider });
  const markExplained = (p: Passage) => {
    state.explained = [...state.explained.filter((e) => e.slug !== p.slug), { slug: p.slug, title: p.title }];
  };

  if (redactedKinds.includes("secret")) say(COPY.redactedSecret[locale]);
  else if (redactedKinds.length) say(COPY.redactedNumber[locale]);

  if (own) say(own.text, { sources: own.payload.sources }, own.provider);

  const notNow: Reply = { label: REPLIES.notNow[locale], input: { type: "action", action: "decline_visit" } };
  /** Position déjà partagée : les points partent tout de suite. Sinon, le conseiller la demande. */
  const askArea = (lead?: string) => here ? propose({ lat: here.lat, lng: here.lng }, null, true, here.accuracy ?? null, lead) : say(COPY.askArea[locale], { panel: { type: "area" }, replies: [notNow] });
  const showPoints = (text: string, near: Nearby) => say(text, { panel: { type: "points", ...near, service: state.domain }, replies: [notNow] });
  const propose = async (at: LatLng, name: string | null, shared: boolean, accuracy: number | null, lead?: string) => {
    const { points, farKm } = await closestPoints(at, state.domain);
    if (!points.length) return say(COPY.noPoint[locale]);
    state.nearby = { pointIds: points.map((x) => x.id), place: name ?? placeNear(at), shared };
    const text = nearbyText({ place: state.nearby.place, shared, count: points.length, farKm, vague: (accuracy ?? 0) > 2000 })[locale];
    return showPoints(lead ? `${lead} ${text}` : text, state.nearby);
  };
  /** Le dossier lui-même est créé par submitIfReady, juste après ce tour. */
  const review = async () => {
    const point = state.pointId ? await getPoint(state.pointId) : null;
    if (!point) {
      state.stage = "locate";
      return askArea();
    }
    say(locale === "ha" ? `${point.name}, na ji.` : `${point.name}, c'est noté.`);
  };

  let missed = false;
  const render = async (d: Directive): Promise<void> => {
    const domain = state.domain ? DOMAINS[state.domain] : null;
    switch (d.kind) {
      case "say":
        return say(COPY[d.key][locale], d.key === "greeting" ? { replies: domainReplies(locale) } : {});
      case "tell":
        return say(d.text[locale]);
      case "ack":
        return domain?.ack[locale] ? say(domain.ack[locale]) : undefined;
      case "caveat":
        return domain?.caveat ? say(domain.caveat[locale]) : undefined;
      case "clarify":
        return say(COPY.clarify[locale], { replies: domainReplies(locale) });
      case "ask": {
        const q = pendingQuestion(state);
        if (!q) return;
        // Les questions oui/non s'analysent dans l'ordre inverse de leur affichage.
        const options = q.options.some((o) => o.value === "yes") ? [...q.options].reverse() : q.options;
        return say(q.text[locale], { replies: options.map((o) => ({ label: o.label[locale], input: { type: "option", value: o.value } })) });
      }
      case "answer": {
        const passages = (await searchKnowledge(d.query, { locale, domain: d.domain })).filter((p) => p.score >= MIN_SCORE);
        const r = passages.length
          ? await runAi((p) => p.compose({ locale, question: d.query, passages, history: conv.messages }), (v) => v)
          : { value: null, provider: "workflow" };
        if (!r.value) {
          missed = true;
          return say(COPY.noInfo[locale]);
        }
        const used = r.provider === "local" ? passages.slice(0, 1) : passages;
        used.forEach(markExplained);
        return say(r.value, { sources: used.map(sourceOf) }, r.provider);
      }
      case "document": {
        const doc = await getValidatedDocument(d.slug, locale);
        if (!doc) {
          missed = true;
          return say(COPY.noInfo[locale]);
        }
        markExplained(doc);
        return say(doc.content, { sources: [sourceOf(doc)] }, "document");
      }
      case "simplify": {
        const last = state.explained.at(-1);
        const doc = last && (await getValidatedDocument(last.slug, locale));
        if (!doc) return say(COPY.noInfo[locale]);
        const r = await runAi((p) => p.simplify(doc, locale), (v) => v);
        return say(r.value, { sources: [sourceOf(doc)] }, r.provider);
      }
      case "guide_step": {
        const doc = domain?.guideSlug ? await getValidatedDocument(domain.guideSlug, locale) : null;
        const steps = doc ? splitParagraphs(doc.content) : [];
        if (!doc || !steps[d.index]) {
          state.stage = "locate";
          say(COPY.noInfo[locale]);
          return askArea();
        }
        markExplained(doc);
        return say(steps[d.index]!, {
          step: { index: d.position, total: d.total },
          sources: [sourceOf(doc)],
          replies: (["step_solved", "step_next", "step_skip"] as const).map((a) => ({ label: ACTION_LABELS[a]![locale], input: { type: "action", action: a } })),
        }, "document");
      }
      case "ask_if_helped":
        if (missed) {
          // Rien de validé à répondre : un agent peut prendre le relais si le client le souhaite.
          state.stage = "locate";
          state.domain ??= "other";
          return here ? askArea() : say(COPY.areaIfWanted[locale], { panel: { type: "area" } });
        }
        return say(COPY.didItHelp[locale], {
          replies: [
            ...(d.repair ? [{ label: REPLIES.repair[locale], primary: true, input: { type: "action", action: "choose_domain", value: "connectivity" } } as Reply] : []),
            { label: REPLIES.helped[locale], input: { type: "action", action: "helped" } },
            ...(state.explained.length ? [{ label: REPLIES.simpler[locale], input: { type: "action", action: "simplify" } } as Reply] : []),
            { label: REPLIES.seeAgent[locale], input: { type: "action", action: "start_visit" } },
          ],
        });
      case "ask_area":
        return askArea();
      case "area_unknown":
        if (here) return askArea(COPY.areaUnknownHere[locale]);
        return say(`${COPY.areaUnknown[locale]} Plateau, Yantala, Grand Marché, Maradi.`, { panel: { type: "area" }, replies: [notNow] });
      case "nearby":
        return propose(d.near.at, d.near.name, d.shared, d.accuracy);
      case "points_again":
        return state.nearby ? showPoints(COPY.pointsAgain[locale], state.nearby) : askArea();
      case "review":
        return review();
    }
  };
  for (const d of step.directives) await render(d);

  await withActor(client(clientKey), async (tx) => {
    const updated = await tx.query(
      `update conversations set state=$3::jsonb, intent=$4, locale=$5, last_active_at=clock_timestamp()
       where id=$1 and last_active_at=$2::timestamptz returning id`,
      [id, conv.version, JSON.stringify(state), state.domain, locale]);
    if (!updated.length) throw new AppError("conflict", "Un autre message est en cours de traitement. Réessayez.");
    if (!drafts.length) return; // position arrivée trop tard : sans effet
    await tx.query("insert into messages (conversation_id, role, content, was_redacted, heard, heard_score) values ($1,'client',$2,$3,$4,$5)", [id, shown, redactedKinds.length > 0, heard?.label ?? null, heard?.p ?? null]);
    for (const m of drafts) {
      await tx.query("insert into messages (conversation_id, role, content, payload, provider) values ($1,'assistant',$2,$3::jsonb,$4)",
        [id, m.content, JSON.stringify(m.payload), m.provider]);
    }
  });
  return getConversation(clientKey, id);
}

/** Chat d'une entreprise : une question, une réponse tirée de ses fichiers. */
async function companyTurn(clientKey: string, conv: Awaited<ReturnType<typeof loadState>>, company: Company, input: TurnInput): Promise<ConversationView> {
  if (input.type !== "text") throw new AppError("bad_request", "Écrivez votre question.");
  const { text, kinds } = redact(input.text.trim());
  const reply = await companyReply(company, text, conv.messages);
  const content = kinds.includes("secret") ? `J'ai masqué un code dans votre message. N'envoyez jamais un code secret ici.\n\n${reply.text}` : reply.text;
  await withActor(client(clientKey), async (tx) => {
    const updated = await tx.query("update conversations set last_active_at=clock_timestamp() where id=$1 and last_active_at=$2::timestamptz returning id", [conv.id, conv.version]);
    if (!updated.length) throw new AppError("conflict", "Un autre message est en cours de traitement. Réessayez.");
    await tx.query("insert into messages (conversation_id, role, content, was_redacted, unanswered) values ($1,'client',$2,$3,$4)", [conv.id, text, kinds.length > 0, reply.unanswered]);
    await tx.query("insert into messages (conversation_id, role, content, payload, provider) values ($1,'assistant',$2,$3::jsonb,$4)", [conv.id, content, JSON.stringify(reply.payload), reply.provider]);
  });
  return getConversation(clientKey, conv.id);
}

/** Textes des étapes guidées, seulement si le client en a réellement parcouru. */
export async function guideSteps(state: ConvState, locale: Locale): Promise<string[]> {
  const slug = state.domain && DOMAINS[state.domain].guideSlug;
  if (!slug || !state.steps.length) return [];
  const doc = await getValidatedDocument(slug, locale);
  return doc ? splitParagraphs(doc.content) : [];
}

export const aiStatus = () => providerName();
