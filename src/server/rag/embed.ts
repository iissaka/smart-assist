import { normalize } from "@/lib/text";

export const EMBEDDING_DIM = 384;

export interface EmbeddingProvider {
  readonly name: string;
  embed(texts: string[]): Promise<number[][]>;
}

const fnv = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
};

/**
 * Vecteurs locaux par hachage de trigrammes. Ils rapprochent les graphies voisines (fautes, haoussa
 * sans dictionnaire), mais ne sont PAS sémantiques. Pour un pilote : brancher ici un vrai modèle
 * d'embeddings et réindexer.
 */
export const localEmbeddings: EmbeddingProvider = {
  name: "trigrammes-locaux",
  async embed(texts) {
    return texts.map((text) => {
      const v = new Array<number>(EMBEDDING_DIM).fill(0);
      for (const word of normalize(text).split(/[^a-z0-9]+/).filter((w) => w.length > 2)) {
        const padded = `^${word}$`;
        for (let i = 0; i <= padded.length - 3; i++) {
          const h = fnv(padded.slice(i, i + 3));
          v[h % EMBEDDING_DIM]! += h & 0x10000 ? 1 : -1;
        }
      }
      const norm: number = Math.hypot(...v) || 1;
      if (!v.some(Boolean)) v[0] = 1; // un vecteur nul n'a pas de distance cosinus
      return v.map((x) => x / norm);
    });
  },
};

export const embeddings = (): EmbeddingProvider => localEmbeddings;
export const toVector = (v: number[]) => `[${v.map((x) => x.toFixed(6)).join(",")}]`;
