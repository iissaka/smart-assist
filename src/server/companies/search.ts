import { normalize } from "@/lib/text";

export interface Passage { id: number; file: string; updatedAt: string; kind: "text" | "row" | "qa"; context: string; heading: string; content: string }
export interface Hit { passage: Passage; score: number }

/** En dessous, le chat dit qu'il ne sait pas au lieu de deviner. */
export const ENOUGH = 0.5;

const STOP = new Set(("a ai as au aux avec avez avoir avons bonjour bonsoir c ca car ce ces cet cette chez comme comment d dans de des dire dois doit donc du elle elles en es est et etes etre eu faire fait faut "
  + "hello il ils j je l la le les leur lui m ma mais me merci mes moi mon n ne ni nos notre nous on ont ou par pas peut peux plait pour pouvez pourrais puis pouvoir qu quand que quel quelle quelles quels qui quoi s sa salut "
  + "sans se ses si son sont sur svp t ta te tes toi ton tous tout toute toutes tres tu un une vais veut veux voudrais vos votre vous y est-ce savoir dites moi donner donnez avoir existe the of is are what how do does you your i my to in on and for can").split(" "));

/** Mots que les gens emploient l'un pour l'autre. Chaque groupe compte comme un seul sens. */
const SENSES = [
  "horaire heure ouvert ouverture ouvrir ouvre fermer ferme fermeture ferment planning",
  "prix tarif cout coute couter coutent combien cher montant frais tarification grille payer",
  "adresse situe situer trouver trouve localisation lieu emplacement quartier rue plan acces siege",
  "contact contacter telephone tel numero appeler appel joindre whatsapp email mail ecrire courriel",
  "livraison livrer livre livrez expedition expedier domicile envoi coursier",
  "paiement payer regler reglement paye carte especes mobile money virement cheque nita amana",
  "retour rembourser remboursement echanger echange annuler annulation reprise",
  "rendez-vous rdv reserver reservation creneau prendre booking",
  "document papier piece dossier justificatif fournir formulaire",
  "delai duree temps attendre attente rapide jours longtemps",
  "garantie garanti panne reparer reparation casse defectueux sav",
  "embauche recrutement recruter emploi stage postuler candidature travail cv",
  "inscription inscrire inscrit adhesion abonnement abonner enregistrer",
  "promotion promo reduction remise solde offre rabais",
  "enfant bebe junior scolaire eleve jeune",
  "dimanche samedi weekend week-end",
];

/** Racine d'un mot français : « livraisons », « livrer » et « livré » se rejoignent. */
export function stem(w: string): string {
  let s = w.replace(/(?<=.{3})[sx]$/, "");
  if (s.length > 5) s = s.replace(/(issements?|issement|ations?|ement|ments?|euses?|eurs?|ances?|ences?|iques?|ables?|ibles?|antes?|ees?|aient|erons|erez|eront|ait|ant|ent|ons|ez|er|ir|ee|es|e)$/, "");
  else if (s.length > 3) s = s.replace(/(ez|er|ee|e)$/, "");
  return s.length >= 3 ? s : w;
}
const tokens = (text: string) => normalize(text).replace(/week[- ]end/g, "weekend").replace(/rendez[- ]vous/g, "rdv").split(/[^a-z0-9]+/).filter((w) => (w.length > 1 || /\d/.test(w)) && !STOP.has(w)).map(stem);

const SENSE_OF = new Map<string, number[]>();
for (const [i, g] of SENSES.entries()) for (const w of g.split(" ").flatMap(tokens)) SENSE_OF.set(w, [...new Set([...(SENSE_OF.get(w) ?? []), i])]);

const grams = (w: string) => { const p = ` ${w} `; return new Set(Array.from({ length: p.length - 1 }, (_, i) => p.slice(i, i + 2))); };
/** Ressemblance de deux mots, pour les fautes de frappe. */
function alike(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2 || a[0] !== b[0]) return 0;
  const x = grams(a), y = grams(b);
  let n = 0;
  for (const g of x) if (y.has(g)) n++;
  return (2 * n) / (x.size + y.size);
}

interface Doc { passage: Passage; head: Set<string>; around: Set<string>; body: Map<string, number>; length: number; senses: Set<number>; headSenses: Set<number> }

/** Index de recherche d'une entreprise : code du projet, en mémoire, sans service extérieur. */
export class Index {
  private readonly docs: Doc[];
  private readonly df = new Map<string, number>();
  private readonly average: number;

  constructor(passages: Passage[]) {
    this.docs = passages.map((passage) => {
      const head = new Set(tokens(passage.heading)), around = new Set(tokens(`${passage.context} ${passage.file.replace(/\.\w+$/, "").replace(/_/g, " ")}`)), body = new Map<string, number>();
      const list = tokens(passage.content);
      for (const w of list) body.set(w, (body.get(w) ?? 0) + 1);
      const senses = (ws: Iterable<string>) => new Set([...ws].flatMap((w) => SENSE_OF.get(w) ?? []));
      return { passage, head, around, body, length: list.length + head.size, senses: senses([...around, ...body.keys()]), headSenses: senses(head) };
    });
    for (const d of this.docs) for (const w of new Set([...d.head, ...d.around, ...d.body.keys()])) this.df.set(w, (this.df.get(w) ?? 0) + 1);
    this.average = this.docs.reduce((n, d) => n + d.length, 0) / (this.docs.length || 1);
  }
  get size() { return this.docs.length; }

  search(query: string, limit = 8): Hit[] {
    const raw = [...new Set(tokens(query))].slice(0, 30);
    if (!raw.length || !this.docs.length) return [];
    const n = this.docs.length;
    const terms = raw.map((w) => {
      let word = w;
      if (!this.df.has(w) && w.length >= 4 && !SENSE_OF.has(w)) {
        let best = 0.62;
        for (const v of this.df.keys()) { const s = alike(w, v); if (s > best) { best = s; word = v; } }
      }
      // Un mot rare distingue mieux une réponse. Un mot inconnu de l'entreprise pèse lourd : la question sort sans doute de ses documents.
      return { word, weight: Math.log(1 + n / (0.5 + (this.df.get(word) ?? 0))) + 0.3, senses: SENSE_OF.get(word) ?? [] };
    });
    const total = terms.reduce((s, t) => s + t.weight, 0);
    return this.docs.map((d) => {
      let found = 0, rank = 0;
      for (const t of terms) {
        const tf = d.body.get(t.word) ?? 0;
        const hit = d.head.has(t.word) ? 1 : tf ? 0.85 : d.around.has(t.word) ? 0.8
          : t.senses.some((s) => d.headSenses.has(s)) ? 0.85 : t.senses.some((s) => d.senses.has(s)) ? 0.65 : 0;
        found += t.weight * hit;
        rank += t.weight * (tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * (d.length / this.average)));
      }
      // Un titre entièrement repris par la question désigne la bonne réponse.
      const covered = d.head.size ? [...d.head].filter((w) => terms.some((t) => t.word === w || t.senses.some((s) => SENSE_OF.get(w)?.includes(s)))).length / d.head.size : 0;
      return { passage: d.passage, score: 0.82 * (found / total) + 0.12 * covered + 0.06 * Math.min(1, rank / (total * 2)) };
    }).filter((h) => h.score > 0.2).sort((a, b) => b.score - a.score || a.passage.id - b.passage.id).slice(0, limit);
  }

  /** Phrases du passage qui répondent le mieux, dans leur ordre d'origine. */
  excerpt(query: string, text: string, max = 520): string {
    if (text.length <= max) return text;
    const q = new Set(tokens(query)), senses = new Set([...q].flatMap((w) => SENSE_OF.get(w) ?? []));
    const parts = text.split(/\n+|(?<=[.!?])\s+(?=\p{Lu})/u).filter((s) => s.trim());
    const value = parts.map((p) => tokens(p).reduce((s, w) => s + (q.has(w) ? 1 : SENSE_OF.get(w)?.some((x) => senses.has(x)) ? 0.6 : 0), 0));
    let from = value.indexOf(Math.max(...value)), to = from, length = parts[from]!.length;
    for (;;) {
      const after = to + 1 < parts.length ? value[to + 1]! + 0.1 : -1, before = from > 0 ? value[from - 1]! : -1;
      const next = after >= before ? to + 1 : from - 1;
      if ((after < 0 && before < 0) || length + parts[next]!.length > max) break;
      length += parts[next]!.length + 1;
      if (next > to) to = next; else from = next;
    }
    return parts.slice(from, to + 1).join(parts.length > 1 && text.includes("\n") ? "\n" : " ");
  }
}
