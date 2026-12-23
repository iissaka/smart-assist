import { providerName, runAi } from "../ai";
import { guess } from "../ai/brain";
import { SURE } from "../ai/nlu";
import type { Passage as Doc } from "../rag/search";
import type { MessagePayload } from "../conversation/service";
import { ENOUGH, type Hit } from "./search";
import { indexOf, suggestions, type Company } from "./service";

export interface Answer { text: string; provider: string; payload: MessagePayload; score: number }
type History = { role: "client" | "assistant"; content: string }[];

const lines = (h: Hit) => (h.passage.kind === "row" ? `• ${h.passage.heading}${h.passage.content === h.passage.heading ? "" : ` — ${h.passage.content.replace(/\n/g, ", ")}`}` : h.passage.content);

/** Cherche la réponse dans les fichiers de l'entreprise. null : rien d'assez sûr. */
export async function answerFromFiles(company: Company, question: string, history: History, least = ENOUGH): Promise<Answer | null> {
  const index = await indexOf(company.id);
  let query = question, hits = index.search(question);
  // « Et le dimanche ? » ne se comprend qu'avec la question d'avant.
  const before = history.findLast((m) => m.role === "client")?.content;
  if (before && question.split(/\s+/).length <= 6 && (/^(et|ou|alors|aussi)\b/i.test(question) || (hits[0]?.score ?? 0) < least)) {
    const wider = index.search(`${before} ${question}`);
    const shared = wider.filter((h) => hits.some((x) => x.passage.id === h.passage.id));
    if (shared[0] && shared[0].score >= least) { query = `${before} ${question}`; hits = shared; }
  }
  const best = hits[0];
  if (!best || best.score < least) return null;

  // Plusieurs lignes d'un même tableau répondent ensemble (« Quels sont vos tarifs ? »).
  const rows = best.passage.kind === "row" ? hits.filter((h) => h.passage.kind === "row" && h.passage.file === best.passage.file && h.score >= best.score * 0.93) : [];
  const used = rows.length > 1 ? rows : [best];
  let text = rows.length > 1 ? rows.map(lines).join("\n") : best.passage.kind === "row" ? lines(best).slice(2) : index.excerpt(query, best.passage.content);
  let provider = "fichiers";
  if (providerName() !== "local") {
    const docs = hits.slice(0, 5).map(({ passage: p, score }): Doc => ({
      documentId: String(p.id), slug: String(p.id), title: [p.context, p.heading].filter(Boolean).join(" › ") || p.file, domain: "", source: p.file, content: p.content, simpleSummary: null, validatedAt: p.updatedAt, score,
    }));
    const r = await runAi((p) => p.compose({ locale: "fr", question, passages: docs, history, company: company.name }), (v) => v);
    if (r.value && r.provider !== "local") ({ value: text, provider } = r as { value: string; provider: string });
  }
  const more = hits.filter((h) => !used.includes(h) && h.passage.kind !== "row" && h.passage.heading && h.passage.heading !== best.passage.heading && h.score >= 0.35).slice(0, 2);
  return {
    text, provider, score: best.score,
    payload: {
      sources: [...new Map(used.map((h) => [h.passage.file, { title: h.passage.file, source: h.passage.context || h.passage.heading, validatedAt: h.passage.updatedAt }])).values()],
      replies: [...new Set(more.map((h) => h.passage.heading))].map((label) => ({ label, input: { type: "text", text: label } })),
    },
  };
}

export async function greeting(company: Company): Promise<{ text: string; payload: MessagePayload }> {
  return {
    text: `Bonjour ! Je suis l'assistant de ${company.name}. Posez-moi votre question.`,
    payload: { replies: (await suggestions(company.id)).map((label) => ({ label, input: { type: "text", text: label } })) },
  };
}

const SMALLTALK: Record<string, (c: Company) => string> = {
  greeting: (c) => `Bonjour ! Que voulez-vous savoir sur ${c.name} ?`,
  thanks: () => "Avec plaisir. Autre chose ?",
  bye: () => "Au revoir, et à bientôt.",
  who: (c) => `Je suis l'assistant virtuel de ${c.name}, pas un humain. Je réponds à partir des informations fournies par ${c.name}.`,
  upset: (c) => `Désolé, je n'ai pas été à la hauteur. Reformulez en quelques mots.${contactLine(c)}`,
  ack: () => "Je vous écoute. Quelle est votre question ?",
};
const contactLine = (c: Company) => (c.contact ? `\n\nVous pouvez aussi contacter ${c.name} : ${c.contact}` : "");

/** Un tour de conversation avec le chat d'une entreprise. */
export async function companyReply(company: Company, text: string, history: History): Promise<{ text: string; payload: MessagePayload; provider: string; unanswered: boolean }> {
  const found = await answerFromFiles(company, text, history);
  const [{ label, p }] = guess(text) as [{ label: string; p: number }];
  const social = SMALLTALK[label];
  if (social && p >= SURE && text.split(/\s+/).length <= 6 && (found?.score ?? 0) < 0.75) return { text: social(company), payload: {}, provider: "workflow", unanswered: false };
  if (found) return { ...found, unanswered: false };
  return {
    text: `Je n'ai pas trouvé cette information dans les documents de ${company.name}, et je préfère ne pas inventer.${contactLine(company)}`,
    payload: { replies: (await greeting(company)).payload.replies?.slice(0, 3), ...(company.engine === "standard" ? { callback: true } : {}) }, provider: "workflow", unanswered: true,
  };
}
