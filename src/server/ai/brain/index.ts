import base from "./model.json";
import { predict, unpack, type Brain, type Guess } from "./net";

export interface ModelInfo { trainedAt: string; control: number; learned: number }
interface Active extends ModelInfo { brain: Brain }
// Sur globalThis : Next.js charge ce module plusieurs fois, le modèle réentraîné doit valoir pour toutes les routes.
const g = globalThis as typeof globalThis & { __asaBrain?: Active };
const active = (): Active => (g.__asaBrain ??= { brain: unpack(base.weights), trainedAt: base.trainedAt, control: base.control, learned: 0 });

/** Remplace le modèle en service. null : retour au modèle livré avec le code. */
export const setBrain = (m: (ModelInfo & { weights: string }) | null) => void (g.__asaBrain = m ? { brain: unpack(m.weights), trainedAt: m.trainedAt, control: m.control, learned: m.learned } : undefined);
export const brainInfo = (): ModelInfo => { const { trainedAt, control, learned } = active(); return { trainedAt, control, learned }; };
export const guess = (text: string): Guess[] => predict(active().brain, text);
