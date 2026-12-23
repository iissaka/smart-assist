/** Entraîne l'IA du projet et enregistre ses poids. Aucun service extérieur. Usage : npm run ai:train */
import { writeFileSync } from "node:fs";
import { CONTROLE, REGLAGE } from "../src/server/ai/brain/control";
import { CORPUS } from "../src/server/ai/brain/corpus";
import { pack, predict, score, train, unpack } from "../src/server/ai/brain/net";

const FILE = "src/server/ai/brain/model.json";
async function main() {
  const t0 = Date.now();
  const net = unpack(pack(await train(CORPUS)));
  const seconds = Math.round((Date.now() - t0) / 1000);
  for (const [text, label] of REGLAGE) {
    const [a, b] = predict(net, text);
    if (a!.label !== label) console.log(`  réglage : « ${text} » → ${a!.label} ${a!.p.toFixed(2)}, ${b!.label} ${b!.p.toFixed(2)} (attendu ${label})`);
  }
  const control = score(net, CONTROLE);
  console.log(`${seconds} s. Réglage : ${(score(net, REGLAGE) * 100).toFixed(0)} %. Contrôle : ${(control * 100).toFixed(0)} % de ${CONTROLE.length} phrases jamais vues.`);
  writeFileSync(FILE, JSON.stringify({ trainedAt: new Date().toISOString(), control, weights: pack(net) }));
}
void main();
