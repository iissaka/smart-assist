import type { L, Locale } from "@/i18n/locales";
import { clean } from "../ai/clean";
import { CONFIDENT, SURE, type Understanding } from "../ai/nlu";
import type { LatLng } from "../locations/geo";
import { findPlace } from "../locations/places";
import type { CopyKey } from "./copy";
import { DOMAINS, relevantQuestions, type DomainCode, type Question, type Slots } from "./definitions";

/**
 * Moteur de parcours : fonction pure, sans IA, sans base, sans recherche documentaire.
 * Il décide QUAND poser une question, conseiller, orienter ou demander un accord.
 * Un modèle de langage ne peut donc ni choisir un point à la place du client, ni créer un dossier.
 */
export type Stage = "open" | "qualify" | "guide" | "followup" | "locate" | "review" | "submitted";

export interface ConvState {
  stage: Stage;
  domain: DomainCode | null;
  slots: Slots;
  asked: string[];
  pending: string | null;
  statements: string[];
  explained: { slug: string; title: string }[];
  steps: { index: number; result: "unresolved" | "resolved" | "skipped" }[];
  /** Étapes retenues pour ce client, dans l'ordre, et position dans cette liste. */
  guideOrder: number[];
  guideIndex: number;
  /** Derniers points proposés. Le quartier suffit pour les réafficher : la position exacte n'est jamais gardée. */
  nearby: Nearby | null;
  pointId: string | null;
}
export interface Nearby { pointIds: string[]; place: string | null; shared: boolean }
export const initialState = (): ConvState => ({
  stage: "open", domain: null, slots: {}, asked: [], pending: null, statements: [], explained: [],
  steps: [], guideOrder: [], guideIndex: 0, nearby: null, pointId: null,
});

export const ACTIONS = ["start_visit", "decline_visit", "helped", "simplify", "step_solved", "step_next", "step_skip", "choose_domain", "back_to_points"] as const;
export type ActionName = (typeof ACTIONS)[number];

export type EngineInput =
  | { type: "text"; text: string; nlu: Understanding }
  | { type: "option"; value: string }
  | { type: "action"; action: ActionName; value?: string }
  | { type: "point"; pointId: string }
  | { type: "position"; at: LatLng; accuracy: number | null };

export type Directive =
  | { kind: "say"; key: CopyKey }
  /** Conclusion tirée des réponses du client. */
  | { kind: "tell"; text: L }
  | { kind: "ack" | "caveat" | "ask" | "clarify"; }
  | { kind: "answer"; query: string; domain: DomainCode | null }
  | { kind: "document"; slug: string }
  | { kind: "simplify" }
  | { kind: "guide_step"; index: number; position: number; total: number }
  | { kind: "ask_if_helped"; repair?: boolean }
  /** Demande où se trouve le client : localisation du téléphone, ou quartier écrit. */
  | { kind: "ask_area" }
  | { kind: "area_unknown" }
  /** Le conseiller situe le client et propose les points les plus proches. */
  | { kind: "nearby"; near: { name: string | null; at: LatLng }; shared: boolean; accuracy: number | null }
  | { kind: "points_again" }
  | { kind: "review" };

export interface Step { state: ConvState; directives: Directive[] }

const currentQuestion = (s: ConvState): Question | null =>
  (s.domain && s.pending && DOMAINS[s.domain].questions.find((q) => q.id === s.pending)) || null;

const guideStep = (s: ConvState): Directive => ({ kind: "guide_step", index: s.guideOrder[s.guideIndex] ?? 0, position: s.guideIndex + 1, total: s.guideOrder.length });

/** Pose la prochaine question utile, puis dépanne pas à pas si c'est possible, sinon conclut. */
function proceed(state: ConvState): Step {
  const d = DOMAINS[state.domain!];
  const next = relevantQuestions(d, state.slots).find((q) => !(q.id in state.slots));
  if (next) {
    const asked = state.asked.includes(next.id) ? state.asked : [...state.asked, next.id];
    return { state: { ...state, stage: "qualify", pending: next.id, asked }, directives: [{ kind: "ask" }] };
  }
  const order = d.guideSteps?.(state.slots);
  if (order?.length) {
    const s: ConvState = { ...state, pending: null, stage: "guide", guideOrder: order, guideIndex: 0 };
    return { state: s, directives: [guideStep(s)] };
  }
  return conclude(state);
}

/** Conclut d'après les réponses. Le client n'est envoyé en agence que si un agent est indispensable. */
function conclude(state: ConvState): Step {
  const a = DOMAINS[state.domain!].advise(state.slots);
  const directives: Directive[] = [];
  if (a.say) directives.push({ kind: "tell", text: a.say });
  if (a.doc) directives.push({ kind: "document", slug: a.doc });
  if (a.caveat) directives.push({ kind: "caveat" });
  directives.push(a.next === "agent" ? { kind: "ask_area" } : { kind: "ask_if_helped", repair: a.repair });
  return { state: { ...state, pending: null, stage: a.next === "agent" ? "locate" : "followup" }, directives };
}

function enterDomain(state: ConvState, domain: DomainCode, text: string | null): Step {
  const d = DOMAINS[domain];
  const s: ConvState = { ...initialState(), statements: state.statements, explained: state.explained, domain };
  if (domain === "products_info") {
    return { state: { ...s, stage: "followup" }, directives: [{ kind: "answer", query: text ?? "produits et services", domain }, { kind: "ask_if_helped" }] };
  }
  if (domain === "other") return { state: s, directives: [{ kind: "ack" }] };
  // Une information déjà donnée n'est pas redemandée. Les réponses oui/non ne sont lues que sur un indice explicite.
  if (text) {
    const t = clean(text);
    for (const [i, q] of d.questions.entries()) {
      const open = i === 0 && !q.options.some((o) => o.value === "yes");
      const hit = q.options.find((o) => o.hint?.test(t) || (open && o.match.test(t)));
      if (hit) s.slots = { ...s.slots, [q.id]: hit.value };
    }
  }
  const next = proceed(s);
  return { ...next, directives: [{ kind: "ack" }, ...next.directives] };
}

/** Le quartier est déjà dans la phrase : on répond tout de suite. Sinon, on le demande. */
function startVisit(s: ConvState, text?: string): Step {
  const near = text ? findPlace(text) : null;
  return {
    state: { ...s, domain: s.domain ?? "other", stage: "locate", pending: null },
    directives: [near ? { kind: "nearby", near, shared: false, accuracy: null } : { kind: "ask_area" }],
  };
}
const DECLINES = /^(non( merci)?|pas maintenant|plus tard|a'?a|ba yanzu ba)\b/;
const YES = /^(oui|ouais|yes|ok|d'accord|eh|na'am|to)\b/;
const NO = /^(non|nn|pas vraiment|pas du tout|a'?a)\b/;
const CANNOT = /\b(peux pas|arrive pas|sais pas (faire|comment)|impossible|ban iya|ba zan iya)\b/;
const SOLVED = /\b(ca marche|c'est bon|ca fonctionne|regle|resolu|c'est revenu|yana aiki|ya yi)\b/;
const UNSOLVED = /\b(toujours|encore|pareil|rien|non|nn|pas|plus|fait|matsala\w*|har yanzu|a'?a)\b/;
const ORDINALS = [/^(le |la |numero )?(1|premier|premiere|na farko)\b/, /^(le |la |numero )?(2|deuxieme|second|seconde|na biyu)\b/, /^(le |la |numero )?(3|troisieme|na uku)\b/];
/** Sujet auquel rattacher une question courante, pour que l'agent sache de quoi il s'agit. */
const FAQ_DOMAIN: Record<string, DomainCode> = {
  portabilite: "other", "sim-mineur": "sim_identification", itinerance: "connectivity", "documents-visite": "sim_identification", "changer-titulaire": "sim_identification",
  "connaitre-numero": "products_info", "sim-4g": "connectivity", "airtel-money-debuter": "airtel_money", "forfaits-tarifs": "bundles_recharge",
};

/** Reprend le fil après une digression. */
function resume(s: ConvState): Directive[] {
  switch (s.stage) {
    case "qualify": return [{ kind: "say", key: "resume" }, { kind: "ask" }];
    case "guide": return [{ kind: "say", key: "resume" }, guideStep(s)];
    case "locate": return [s.nearby ? { kind: "points_again" } : { kind: "ask_area" }];
    case "review": return [{ kind: "review" }];
    case "submitted": return [];
    default: return [{ kind: "ask_if_helped" }];
  }
}

function onText(s: ConvState, text: string, nlu: Understanding): Step {
  const t = clean(text), words = t.split(" ").length;
  const say = (key: CopyKey, ...more: Directive[]): Step => ({ state: s, directives: [{ kind: "say", key }, ...more] });
  const busy = ["qualify", "guide", "locate", "review"].includes(s.stage);

  if (s.stage === "locate" && DECLINES.test(t)) return onAction(s, "decline_visit");
  const q = currentQuestion(s);
  const option = q?.options.find((o) => o.match.test(t));
  // Pendant un parcours, une réponse courte n'est pas une politesse, et il faut être plus sûr pour changer de sujet.
  const stepReply = s.stage === "guide" && !nlu.isQuestion && words <= 10 && (CANNOT.test(t) || SOLVED.test(t) || UNSOLVED.test(t));
  const heard = !busy || nlu.confidence >= SURE;
  const social = option || stepReply || !heard ? null : nlu.smalltalk;
  if (social === "greeting" && s.stage === "open") return say("greeting");
  if (social === "thanks" && !(s.stage === "locate" && findPlace(text))) return say("thanks");
  if (social === "bye") return say("bye");
  if (social === "who") return say("who", ...(busy ? resume(s) : []));
  if (social === "upset") return say("upset", ...(busy ? resume(s) : [{ kind: "clarify" } as const]));
  if (social === "ack" && s.stage === "open") return say("ready");
  if (social === "ack" && s.stage === "followup") return onAction(s, "helped");

  if (nlu.faq && heard && !(s.stage === "qualify" && option)) {
    const answer: Directive = { kind: "document", slug: nlu.faq };
    if (s.stage === "submitted") return { state: s, directives: [answer] };
    if (busy) return { state: s, directives: [answer, ...resume(s)] };
    const statements = [...s.statements, text].slice(-12);
    return { state: { ...initialState(), explained: s.explained, statements, domain: FAQ_DOMAIN[nlu.faq] ?? "other", stage: "followup" }, directives: [answer, { kind: "ask_if_helped" }] };
  }
  if (s.stage === "submitted") {
    return nlu.isQuestion ? { state: s, directives: [{ kind: "answer", query: text, domain: nlu.domain }] } : say("alreadySubmitted");
  }

  const declared = nlu.isQuestion && !option ? s.statements : [...s.statements, text].slice(-12);
  const st = { ...s, statements: declared };

  if (s.stage === "qualify" && q) {
    if (option && !(nlu.isQuestion && text.length > 40)) {
      return proceed({ ...st, slots: { ...s.slots, [q.id]: option.value } });
    }
    if (nlu.isQuestion) return { state: st, directives: [{ kind: "answer", query: text, domain: s.domain }, ...resume(s)] };
    if (nlu.domain && nlu.domain !== s.domain && nlu.confidence >= SURE) return enterDomain(st, nlu.domain, text);
    if (nlu.wantsPoint && heard) return startVisit(st, text);
    // Réponse libre : conservée telle quelle comme déclaration, sans l'interpréter.
    return proceed({ ...st, slots: { ...s.slots, [q.id]: "free" } });
  }
  const strongDomain = nlu.domain && nlu.confidence >= (busy ? SURE : CONFIDENT) ? nlu.domain : null;
  const changes = strongDomain && strongDomain !== s.domain;

  if (s.stage === "guide" && !nlu.isQuestion && !nlu.wantsPoint && words <= 10) {
    if (CANNOT.test(t)) return onAction(s, "step_skip");
    if (SOLVED.test(t) && !/\b(pas|plus|toujours|encore)\b/.test(t)) return onAction(s, "step_solved");
    if (UNSOLVED.test(t) && !changes) return onAction(s, "step_next");
  }
  if (s.stage === "followup" && words <= 4) {
    if (YES.test(t)) return onAction(s, "helped");
    if (NO.test(t)) return onAction(s, "start_visit");
  }
  if (s.stage === "locate" || s.stage === "review") {
    const near = nlu.isQuestion && !nlu.wantsPoint ? null : findPlace(text);
    if (near) return { state: { ...s, stage: "locate" }, directives: [{ kind: "nearby", near, shared: false, accuracy: null }] };
    const picked = s.nearby?.pointIds[ORDINALS.findIndex((re) => re.test(t))];
    if (picked) return choosePoint(s, picked);
  }
  if (s.stage === "locate") {
    if (YES.test(t) && words <= 3) return { state: s, directives: resume(s) };
    if (!nlu.isQuestion && !nlu.wantsPoint && !changes) return { state: s, directives: [{ kind: "area_unknown" }] };
  }
  if (nlu.wantsPoint && (!strongDomain || strongDomain === s.domain || strongDomain === "products_info")) return startVisit(st, text);

  if (changes) {
    if (nlu.isQuestion && s.stage === "review") return { state: s, directives: [{ kind: "answer", query: text, domain: strongDomain }, ...resume(s)] };
    return enterDomain(st, strongDomain, text);
  }
  if (s.domain === "other" && s.stage === "open") {
    return { state: { ...st, stage: "locate" }, directives: [{ kind: "say", key: "noInfo" }, { kind: "ask_area" }] };
  }
  if (s.domain) {
    if (nlu.isQuestion) return { state: st, directives: [{ kind: "answer", query: text, domain: s.domain }, ...resume(s)] };
    // Le client redonne un problème sur le même sujet après une première réponse : on reprend l'analyse.
    if (strongDomain && (s.stage === "open" || s.stage === "followup")) return enterDomain(st, strongDomain, text);
    return { state: st, directives: resume(st) };
  }
  if (nlu.offTopic && nlu.isQuestion && nlu.confidence >= SURE) return say("offTopic", { kind: "clarify" });
  if (nlu.isQuestion && words >= 3) {
    return { state: { ...st, stage: "followup" }, directives: [{ kind: "answer", query: text, domain: null }, { kind: "ask_if_helped" }] };
  }
  return { state: st, directives: [{ kind: "clarify" }] };
}

const choosePoint = (s: ConvState, pointId: string): Step => ({
  state: { ...s, domain: s.domain ?? "other", pointId, stage: "review", pending: null },
  directives: [{ kind: "review" }],
});

function onAction(s: ConvState, action: ActionName, value?: string): Step {
  switch (action) {
    case "choose_domain":
      if (value && value in DOMAINS && s.stage !== "submitted") return enterDomain(s, value as DomainCode, s.statements.at(-1) ?? null);
      break;
    case "start_visit":
      if (s.stage !== "submitted") return startVisit(s);
      break;
    case "back_to_points":
      if (s.stage === "submitted") break;
      return s.nearby ? { state: { ...s, stage: "locate" }, directives: [{ kind: "points_again" }] } : startVisit(s);
      break;
    case "decline_visit":
      if (s.stage !== "submitted") return { state: { ...s, stage: "open", pending: null }, directives: [{ kind: "say", key: "declined" }] };
      break;
    case "helped":
      return { state: { ...s, stage: s.stage === "submitted" ? "submitted" : "open" }, directives: [{ kind: "say", key: "solved" }] };
    case "simplify":
      return { state: s, directives: [{ kind: "simplify" }, ...(s.stage === "submitted" ? [] : resume(s))] };
    case "step_solved":
    case "step_next":
    case "step_skip": {
      if (s.stage !== "guide") break;
      const result = action === "step_solved" ? "resolved" as const : action === "step_skip" ? "skipped" as const : "unresolved" as const;
      const current = s.guideOrder[s.guideIndex] ?? 0;
      const steps = [...s.steps.filter((x) => x.index !== current), { index: current, result }];
      if (result === "resolved") return { state: { ...s, steps, stage: "open" }, directives: [{ kind: "say", key: "solved" }] };
      const next: ConvState = { ...s, steps, guideIndex: s.guideIndex + 1 };
      return next.guideIndex < s.guideOrder.length ? { state: next, directives: [guideStep(next)] } : conclude({ ...s, steps });
    }
  }
  // Action périmée (bouton d'un ancien message) : on reprend là où en est réellement le parcours.
  return { state: s, directives: s.stage === "open" ? [{ kind: "clarify" }] : s.stage === "submitted" ? [{ kind: "say", key: "alreadySubmitted" }] : resume(s) };
}

export function advance(s: ConvState, input: EngineInput): Step {
  switch (input.type) {
    case "text": return onText(s, input.text, input.nlu);
    case "action": return onAction(s, input.action, input.value);
    case "option": {
      const q = currentQuestion(s);
      if (!q?.options.some((o) => o.value === input.value)) return { state: s, directives: resume(s) };
      return proceed({ ...s, slots: { ...s.slots, [q.id]: input.value } });
    }
    case "point":
      if (s.stage === "submitted") return { state: s, directives: [{ kind: "say", key: "alreadySubmitted" }] };
      return choosePoint(s, input.pointId);
    case "position":
      return s.stage === "locate" || s.stage === "review"
        ? { state: { ...s, stage: "locate" }, directives: [{ kind: "nearby", near: { name: null, at: input.at }, shared: true, accuracy: input.accuracy }] }
        : { state: s, directives: [] };
  }
}

export const pendingQuestion = currentQuestion;

/** Libellé affiché pour un clic : calculé ici, jamais repris du navigateur. */
export function labelForOption(s: ConvState, value: string, locale: Locale): string | null {
  return currentQuestion(s)?.options.find((o) => o.value === value)?.label[locale] ?? null;
}
