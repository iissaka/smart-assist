import type { Staff } from "../auth/staff";
import { asSystem } from "../db";
import { AppError } from "../errors";
import { audit } from "../security/audit";
import { redact } from "../security/redact";
import { brainInfo, setBrain } from "./brain";
import { CONTROLE } from "./brain/control";
import { CORPUS } from "./brain/corpus";
import { LABELS, type Label } from "./brain/labels";
import base from "./brain/model.json";
import { pack, score, train, unpack } from "./brain/net";
import { SURE } from "./nlu";

const isLabel = (x: string): x is Label => (LABELS as readonly string[]).includes(x);
const adminOnly = (staff: Staff) => { if (staff.role !== "admin") throw new AppError("forbidden", "Réservé à l'administration."); };
/** Baisse tolérée sur les phrases de contrôle : au-delà, le modèle en service est gardé. */
const TOLERANCE = 0.04;

export interface ToLearn { text: string; heard: Label; p: number; times: number }
export interface Lesson { id: string; text: string; label: Label }

export async function learningState(staff: Staff) {
  adminOnly(staff);
  return asSystem(async (tx) => {
    // Phrases déjà masquées, sans lien vers le client ni la conversation.
    const doubts = await tx.query<{ text: string; heard: string; p: number; times: number }>(
      `select m.content as text, (array_agg(m.heard order by m.id desc))[1] as heard, min(m.heard_score)::float8 as p, count(*)::int as times
       from messages m join conversations c on c.id = m.conversation_id where c.company_id = $2 and m.role = 'client' and m.heard is not null and not m.was_redacted and (m.heard_score < $1 or m.heard = 'unknown')
         and not exists (select 1 from ai_examples e where e.text = m.content)
       group by m.content order by max(m.id) desc limit 30`, [SURE, staff.companyId]);
    const lessons = await tx.query<Lesson>("select id, text, label from ai_examples where label is not null order by created_at desc limit 300");
    return { info: brainInfo(), controlSize: CONTROLE.length, doubts: doubts.filter((d): d is ToLearn => isLabel(d.heard)), lessons: lessons.filter((l) => isLabel(l.label)) };
  });
}

/** Enregistre le bon sens d'une phrase. null : écartée, à ne plus proposer. */
export async function teach(staff: Staff, raw: string, label: Label | null) {
  adminOnly(staff);
  const { text } = redact(raw.trim());
  await asSystem((tx) => tx.query("insert into ai_examples (text, label, created_by) values ($1,$2,$3) on conflict (text) do update set label = excluded.label, created_by = excluded.created_by", [text, label, staff.id]));
}
export async function forget(staff: Staff, id: string) {
  adminOnly(staff);
  await asSystem((tx) => tx.query("delete from ai_examples where id=$1", [id]));
}

const g = globalThis as typeof globalThis & { __asaTraining?: boolean };
/** Réentraîne l'IA avec les phrases de l'agence, la note sur les phrases de contrôle, et ne la met en service que si elle n'a pas régressé. */
export async function retrain(staff: Staff) {
  adminOnly(staff);
  if (g.__asaTraining) throw new AppError("conflict", "Un entraînement est déjà en cours.");
  g.__asaTraining = true;
  try {
    const lessons = await asSystem((tx) => tx.query<{ text: string; label: string }>("select text, label from ai_examples where label is not null"));
    const learned = lessons.filter((l): l is { text: string; label: Label } => isLabel(l.label));
    const weights = pack(await train(CORPUS, learned));
    const control = score(unpack(weights), CONTROLE);
    const accepted = control >= base.control - TOLERANCE;
    const model = { weights, control, learned: learned.length, trainedAt: new Date().toISOString() };
    await asSystem(async (tx) => {
      if (accepted) {
        await tx.query("insert into ai_models (trained_at, control, learned, weights) values ($1,$2,$3,$4)", [model.trainedAt, control, learned.length, weights]);
        await tx.query("delete from ai_models where id not in (select id from ai_models order by id desc limit 5)");
      }
      await audit(tx, { actorType: "staff", actorId: staff.id, action: "ai.train", entity: "ai_model", success: accepted, metadata: { learned: learned.length, control: Math.round(control * 100) } });
    });
    if (accepted) setBrain(model);
    return { accepted, control, learned: learned.length };
  } finally {
    g.__asaTraining = false;
  }
}

/** Au démarrage : reprend le dernier modèle réentraîné, sauf si le code livré en contient un plus récent. */
export async function loadBrain() {
  const [m] = await asSystem((tx) => tx.query<{ trainedAt: Date; control: number; learned: number; weights: string }>('select trained_at as "trainedAt", control, learned, weights from ai_models order by id desc limit 1'));
  if (!m || new Date(m.trainedAt) < new Date(base.trainedAt)) return;
  try {
    setBrain({ ...m, trainedAt: new Date(m.trainedAt).toISOString() });
  } catch {
    console.warn("[ia] modèle enregistré incompatible avec cette version : modèle livré utilisé.");
  }
}
