import type { Locale } from "@/i18n/locales";
import type { Passage } from "../rag/search";
import type { CaseContent } from "../cases/content";
import type { Understanding } from "./nlu";

export interface ComposeInput {
  locale: Locale;
  question: string;
  passages: Passage[];
  /** Entreprise au nom de laquelle le chat répond. Absent : conseiller télécom. */
  company?: string;
  history: { role: "client" | "assistant"; content: string }[];
}
export interface SummaryInput { serviceLabel: string; content: CaseContent }

/**
 * Contrat d'un fournisseur de langage. Il comprend, rédige et résume. Il n'a aucun outil :
 * ni accès à la base, ni création de dossier, ni opération sur une ligne ou un compte.
 */
export interface LlmProvider {
  readonly name: string;
  understand(text: string, locale: Locale): Promise<Understanding>;
  /** null : les passages ne permettent pas de répondre. */
  compose(input: ComposeInput): Promise<string | null>;
  simplify(passage: Passage, locale: Locale): Promise<string>;
  /** Résumé en français, destiné à l'agent. */
  summarize(input: SummaryInput): Promise<string>;
}
