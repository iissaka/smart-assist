/** Outil de réglage : affiche les scores de recherche. Usage : PGLITE_DIR=memory:// npx tsx scripts/rag-scores.ts */
import { closeDb } from "../src/server/db";
import { MIN_SCORE, searchKnowledge } from "../src/server/rag/search";

const QUERIES: [string, string][] = [
  ["pourquoi faut-il une pièce d'identité", "fr"], ["quels documents apporter", "fr"], ["ma sim est perdue", "fr"], ["comment protéger mon compte", "fr"],
  ["quel est le prix du forfait", "fr"], ["mes données partent trop vite", "fr"], ["internet ne marche plus", "fr"], ["yaya zan kare asusuna", "ha"],
  ["quelle est la capitale du Pérou", "fr"], ["recette de la tarte aux pommes", "fr"], ["qui a gagné le match hier soir", "fr"], ["puis-je payer mon électricité", "fr"], ["wanene shugaban kasa", "ha"],
];
async function main() {
  for (const [q, locale] of QUERIES) {
    const hits = await searchKnowledge(q, { locale });
    console.log(`${q}\n   ${hits.map((h) => `${h.score >= MIN_SCORE ? "✓" : "·"} ${h.slug} ${h.score.toFixed(2)}`).join("   ")}`);
  }
  await closeDb();
}
void main();
