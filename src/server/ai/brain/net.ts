import { clean } from "../clean";
import { LABELS, type Label } from "./labels";

/**
 * Réseau de neurones du projet, écrit sans bibliothèque ni service extérieur.
 * Phrase → mots, paires de mots et morceaux de mots → vecteurs appris, moyennés → couche cachée → une probabilité par sens.
 * Les morceaux de mots absorbent les fautes de frappe et les variantes du haoussa.
 */
export const BUCKETS = 8192, DIM = 40, HIDDEN = 64, OUT = LABELS.length;

export interface Net { emb: Float32Array; w1: Float32Array; b1: Float32Array; w2: Float32Array; b2: Float32Array }
export interface Example { text: string; label: Label }

const hash = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0) % BUCKETS;
};

export function features(text: string): number[] {
  const words = clean(text).split(/[^a-z0-9']+/).filter(Boolean).slice(0, 60);
  const out: number[] = [];
  words.forEach((w, i) => {
    out.push(hash(`m:${w}`), hash(`m:${w}`)); // le mot entier compte double
    out.push(hash(`p:${words[i - 1] ?? "^"} ${w}`));
    const padded = `^${w}$`;
    for (const n of [3, 4]) for (let k = 0; k + n <= padded.length; k++) out.push(hash(padded.slice(k, k + n)));
  });
  return out;
}

const random = (seed: number) => () => { // mulberry32 : même graine, même modèle
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

function forward(net: Net, f: number[]) {
  const x = new Float32Array(DIM), h = new Float32Array(HIDDEN), p = new Float32Array(OUT);
  if (f.length) {
    for (const b of f) for (let d = 0, o = b * DIM; d < DIM; d++) x[d]! += net.emb[o + d]!;
    const s = 1 / Math.sqrt(f.length); // racine : une phrase longue garde plus de signal qu'avec une simple moyenne
    for (let d = 0; d < DIM; d++) x[d]! *= s;
  }
  for (let i = 0; i < HIDDEN; i++) {
    let s = net.b1[i]!;
    for (let d = 0, o = i * DIM; d < DIM; d++) s += net.w1[o + d]! * x[d]!;
    h[i] = s > 0 ? s : 0;
  }
  let max = -Infinity, sum = 0;
  for (let k = 0; k < OUT; k++) {
    let s = net.b2[k]!;
    for (let i = 0, o = k * HIDDEN; i < HIDDEN; i++) s += net.w2[o + i]! * h[i]!;
    p[k] = s;
    if (s > max) max = s;
  }
  for (let k = 0; k < OUT; k++) sum += p[k] = Math.exp(p[k]! - max);
  for (let k = 0; k < OUT; k++) p[k]! /= sum;
  return { x, h, p };
}

/** Trois réseaux entraînés séparément votent : leurs erreurs se compensent. */
export type Brain = Net[];
export interface Guess { label: Label; p: number }
/** Les sens possibles, du plus probable au moins probable. */
export const predict = (brain: Brain, text: string): Guess[] => {
  const f = features(text), votes = brain.map((net) => forward(net, f).p);
  return LABELS.map((label, i) => ({ label, p: votes.reduce((s, p) => s + p[i]!, 0) / votes.length })).sort((a, b) => b.p - a.p);
};

const pick = <T,>(r: () => number, xs: readonly T[]) => xs[Math.floor(r() * xs.length)]!;
const expand = (r: () => number, pattern: string) => pattern.replace(/\{([^}]*)\}/g, (_, v: string) => pick(r, v.split("|"))).replace(/\s+/g, " ").trim();
const SOCIAL = new Set<Label>(["greeting", "thanks", "bye", "who", "upset", "ack"]);
const BEFORE = ["bonjour", "bonsoir", "svp", "s'il vous plait", "salut", "chef", "aidez moi", "en fait", "j'ai un probleme", "depuis hier", "sannu", "don allah", "excusez moi"];
const AFTER = ["svp", "merci", "comment faire", "que faire", "aidez moi", "c'est urgent", "don allah", "na gode", "depuis ce matin", "je fais comment", "s'il vous plait", "?"];

/** Une faute de frappe plausible : lettre oubliée, doublée, inversée ou remplacée. */
function typo(r: () => number, text: string) {
  const words = text.split(" "), i = Math.floor(r() * words.length), w = words[i]!;
  if (w.length < 4) return text;
  const k = 1 + Math.floor(r() * (w.length - 2));
  words[i] = [w.slice(0, k) + w.slice(k + 1), w.slice(0, k) + w[k] + w.slice(k), w.slice(0, k) + w[k + 1] + w[k] + w.slice(k + 2), w.slice(0, k) + pick(r, [..."aeiouks"]) + w.slice(k + 1)][Math.floor(r() * 4)]!;
  return words.join(" ");
}
function vary(r: () => number, label: Label, text: string) {
  if (!SOCIAL.has(label)) {
    if (r() < 0.25) text = `${pick(r, BEFORE)} ${text}`;
    if (r() < 0.25) text = `${text} ${pick(r, AFTER)}`;
  }
  return r() < 0.35 ? typo(r, text) : text;
}

const EPOCHS = 14, PER_LABEL = 260, RATE = 0.06, DROP = 0.25, SMOOTH = 0.06;

/**
 * Apprentissage par descente de gradient (Adagrad). `learned` : phrases corrigées par l'agence, revues plusieurs fois par passage.
 * Rend la main régulièrement : le serveur continue de répondre pendant l'entraînement.
 */
export async function train(corpus: Record<Label, string[]>, learned: Example[] = []): Promise<Brain> {
  const brain: Brain = [];
  for (const seed of [7, 21, 42]) brain.push(await trainOne(corpus, learned, seed));
  return brain;
}
async function trainOne(corpus: Record<Label, string[]>, learned: Example[], seed: number): Promise<Net> {
  const r = random(seed);
  const init = (n: number, s: number) => Float32Array.from({ length: n }, () => (r() * 2 - 1) * s);
  const net: Net = { emb: init(BUCKETS * DIM, 0.05), w1: init(HIDDEN * DIM, Math.sqrt(6 / (HIDDEN + DIM))), b1: new Float32Array(HIDDEN), w2: init(OUT * HIDDEN, Math.sqrt(6 / (HIDDEN + OUT))), b2: new Float32Array(OUT) };
  const g2 = { emb: new Float32Array(BUCKETS * DIM), w1: new Float32Array(HIDDEN * DIM), b1: new Float32Array(HIDDEN), w2: new Float32Array(OUT * HIDDEN), b2: new Float32Array(OUT) };
  const step = (key: keyof Net, i: number, g: number, rate: number) => {
    const acc = (g2[key][i]! += g * g);
    net[key][i]! -= (rate * g) / (Math.sqrt(acc) + 1e-6);
  };
  const dh = new Float32Array(HIDDEN), dx = new Float32Array(DIM);

  for (let epoch = 0; epoch < EPOCHS; epoch++) {
    const rate = RATE * (1 - epoch / EPOCHS) + 0.004;
    const batch: [string, number][] = [];
    LABELS.forEach((label, k) => { for (let n = 0; n < PER_LABEL; n++) batch.push([vary(r, label, expand(r, pick(r, corpus[label]))), k]); });
    for (const e of learned) for (let n = 0; n < 6; n++) batch.push([n ? vary(r, e.label, e.text) : e.text, LABELS.indexOf(e.label)]);
    for (let i = batch.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [batch[i], batch[j]] = [batch[j]!, batch[i]!]; }

    for (let n = 0; n < batch.length; n++) {
      if (n % 200 === 0) await new Promise((done) => setImmediate(done));
      const [text, target] = batch[n]!;
      const f = features(text).filter(() => r() > DROP); // en oublier une partie oblige à ne pas dépendre d'un seul mot
      if (!f.length) continue;
      const { x, h, p } = forward(net, f);
      dh.fill(0);
      dx.fill(0);
      for (let k = 0; k < OUT; k++) {
        const g = p[k]! - (k === target ? 1 - SMOOTH : 0) - SMOOTH / OUT;
        step("b2", k, g, rate);
        for (let i = 0, o = k * HIDDEN; i < HIDDEN; i++) if (h[i]! > 0) { dh[i]! += g * net.w2[o + i]!; step("w2", o + i, g * h[i]!, rate); }
      }
      for (let i = 0; i < HIDDEN; i++) {
        if (h[i]! <= 0) continue;
        const g = dh[i]!;
        step("b1", i, g, rate);
        for (let d = 0, o = i * DIM; d < DIM; d++) { dx[d]! += g * net.w1[o + d]!; step("w1", o + d, g * x[d]!, rate); }
      }
      const s = 1 / Math.sqrt(f.length);
      for (const b of f) for (let d = 0, o = b * DIM; d < DIM; d++) step("emb", o + d, dx[d]! * s, rate);
    }
  }
  return net;
}

/** Part des phrases dont le premier sens proposé est le bon. */
export const score = (brain: Brain, samples: readonly (readonly [string, Label])[]) =>
  samples.filter(([text, label]) => predict(brain, text)[0]!.label === label).length / samples.length;

const KEYS = ["emb", "w1", "b1", "w2", "b2"] as const;
/** Un octet par poids, précédé de son échelle : environ 1,3 Mo une fois écrit en texte. */
export function pack(brain: Brain): string {
  const parts = brain.flatMap((net) => KEYS.map((k) => {
    const v = net[k];
    let max = 1e-9;
    for (const x of v) max = Math.max(max, Math.abs(x));
    const scale = new Uint8Array(new Float32Array([max / 127]).buffer);
    return Buffer.concat([scale, new Uint8Array(Int8Array.from(v, (x) => Math.round((x / max) * 127)).buffer)]);
  }));
  return Buffer.concat(parts).toString("base64");
}
export function unpack(text: string): Brain {
  const all = Buffer.from(text, "base64");
  const sizes = { emb: BUCKETS * DIM, w1: HIDDEN * DIM, b1: HIDDEN, w2: OUT * HIDDEN, b2: OUT };
  const one = KEYS.reduce((n, k) => n + 4 + sizes[k], 0);
  if (!all.length || all.length % one) throw new Error("Modèle incompatible : relancez npm run ai:train.");
  let at = 0;
  return Array.from({ length: all.length / one }, () => Object.fromEntries(KEYS.map((k) => {
    const scale = all.readFloatLE(at);
    const v = Float32Array.from({ length: sizes[k] }, (_, i) => all.readInt8(at + 4 + i) * scale);
    at += 4 + sizes[k];
    return [k, v];
  })) as unknown as Net);
}
