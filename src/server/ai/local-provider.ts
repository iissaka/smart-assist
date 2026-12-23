import { splitParagraphs } from "../rag/documents";
import { understandLocally } from "./nlu";
import type { LlmProvider } from "./types";

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** L'IA du projet : comprend avec son propre réseau de neurones, répond avec le texte des documents validés. */
export const localProvider: LlmProvider = {
  name: "local",
  async understand(text) {
    return understandLocally(text);
  },
  async compose({ passages }) {
    const best = passages[0];
    if (!best) return null;
    return splitParagraphs(best.content).slice(0, 3).join("\n\n");
  },
  async simplify(passage) {
    return passage.simpleSummary ?? splitParagraphs(passage.content)[0]!;
  },
  async summarize({ serviceLabel, content: { details } }) {
    const parts = [`${serviceLabel}.`];
    if (details.declared.length) parts.push(`Le client déclare : ${details.declared.map(lowerFirst).join(" ; ")}.`);
    else if (details.clientWords[0]) parts.push(`Demande exprimée : « ${details.clientWords[0]} »`);
    const tried = details.stepsDone.filter((x) => x.result === "unresolved").length;
    if (tried) parts.push(`${tried} vérification${tried > 1 ? "s" : ""} à distance déjà faite${tried > 1 ? "s" : ""} selon le client, sans succès.`);
    if (details.toVerify[0]) parts.push(`À vérifier en priorité : ${lowerFirst(details.toVerify[0])}.`);
    return parts.join(" ");
  },
};
