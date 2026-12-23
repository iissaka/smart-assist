import type { Locale } from "@/i18n/locales";
import { DOMAINS, relevantQuestions } from "../workflow/definitions";
import type { ConvState } from "../workflow/engine";

/** Contenu structuré d'un dossier : sépare strictement déclaré, expliqué, à vérifier et réservé à l'agent. */
export interface CaseDetails {
  declared: string[];
  clientWords: string[];
  explained: string[];
  questionsAsked: string[];
  stepsDone: { label: string; result: "unresolved" | "resolved" | "skipped" }[];
  toVerify: string[];
  agentOnly: string[];
}
export interface CaseContent {
  details: CaseDetails;
  priority: "normal" | "elevated" | "high";
  priorityReason: string;
  recommendedAction: string;
}

export function buildCaseContent(s: ConvState, locale: Locale, guideSteps: string[] = []): CaseContent {
  const d = DOMAINS[s.domain ?? "other"];
  const p = d.priority?.(s.slots);
  return {
    details: {
      declared: relevantQuestions(d, s.slots).flatMap((q) => {
        const o = q.options.find((x) => x.value === s.slots[q.id]);
        return o ? [o.declared[locale]] : [];
      }),
      // Une phrase qui contenait un code secret n'apprend rien à l'agent : elle n'est pas transmise.
      clientWords: s.statements.filter((w) => !w.includes("[code masqué]")).slice(0, 6),
      explained: [...new Set(s.explained.map((e) => e.title))],
      questionsAsked: d.questions.filter((q) => s.asked.includes(q.id)).map((q) => q.text[locale]),
      stepsDone: s.steps.flatMap((x) => (guideSteps[x.index] ? [{ label: guideSteps[x.index]!, result: x.result }] : [])),
      toVerify: d.toVerify.map((x) => x[locale]),
      agentOnly: d.agentOnly.map((x) => x[locale]),
    },
    priority: p?.level ?? "normal",
    priorityReason: p?.reason ?? "Aucun élément déclaré ne justifie une priorité particulière.",
    recommendedAction: d.recommendedAction,
  };
}
