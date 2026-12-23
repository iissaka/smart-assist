/** Outil de réglage : joue des conversations types et affiche les réponses. Usage : DEMO_MODE=true PGLITE_DIR=memory:// npx tsx scripts/essais.ts */
import { handleTurn, startConversation } from "../src/server/conversation/service";
import { closeDb } from "../src/server/db";

const TALKS: string[][] = [
  ["bjr g acheté 1 puce dans la rue c a quel nom svp"],
  ["ma puce est bloquée depuis hier"],
  ["j'ai perdu mon téléphone avec ma sim dedans"],
  ["on m'a volé mon téléphone, je veux bloquer ma ligne"],
  ["j'ai envoyé 10000 francs au mauvais numéro", "ce matin"],
  ["j'ai envoyé de l'argent à mon frère mais il n'a rien reçu"],
  ["quelqu'un m'appelle et dit qu'il est d'airtel il demande mon code"],
  ["on m'a arnaqué sur airtel money"],
  ["j'ai oublié mon code secret"],
  ["mon crédit disparaît tout seul"],
  ["j'ai rechargé 1000f et je n'ai rien reçu"],
  ["quel forfait internet pour whatsapp"],
  ["c'est combien le forfait 1 giga"],
  ["la connexion est trop lente a la maison"],
  ["je capte pas"],
  ["mon téléphone affiche pas de service"],
  ["comment activer le roaming pour aller au Bénin"],
  ["comment installer esim", "oui"],
  ["mon téléphone accepte pas esim"],
  ["comment avoir airtel money"],
  ["comment retirer de l'argent"],
  ["je veux changer la sim en 4g"],
  ["je veux garder mon numéro mais changer d'opérateur"],
  ["je veux connaitre mon numero"],
  ["quels papiers je dois apporter"],
  ["vous êtes ouvert le dimanche ?"],
  ["où est l'agence la plus proche de wadata"],
  ["tu es un robot ?"],
  ["qui es tu"],
  ["tu es nul tu comprends rien"],
  ["ok"],
  ["au revoir"],
  ["aide moi"],
  ["je veux parler à quelqu'un"],
  ["Ina so in san sunan da aka yi wa layina rajista"],
  ["na aika kudi zuwa lambar da ba daidai ba", "yau"],
  ["na manta lambar sirri ta"],
  ["wayata ba ta da network"],
  ["katin sim dina ya bata"],
  ["nawa ne kunshin data"],
  ["ma sim est au nom de quelqu'un d'autre, comment la mettre à mon nom"],
  ["Identification de ma SIM", "Agence ou point agréé", "Oui", "Oui", "Oui"],
  ["j'ai acheté ma sim chez un vendeur ambulant", "non", "oui", "oui", "Plateau", "le deuxième"],
  ["internet ne marche plus", "toujours pareil", "je peux pas", "fait, toujours rien", "c'est fait toujours pas"],
  ["quel forfait pour regarder des vidéos"],
  ["il y a une agence ouverte le dimanche ?", "Banifandou"],
  ["je suis mineur est ce que je peux avoir une sim"],
];
async function main() {
  let n = 0;
  for (const talk of TALKS) {
    const key = `essai-${n++}`;
    let c = await startConversation(key, "fr");
    let seen = c.messages.length;
    for (const text of talk) {
      c = await handleTurn(key, c.id, { type: "text", text });
      for (const m of c.messages.slice(seen)) {
        const r = m.payload.replies?.map((x) => x.label).join(" | ");
        console.log(`${m.role === "client" ? "\n>>" : "  "} ${m.content.replace(/\n+/g, " / ").slice(0, 170)}${r ? `  [${r}]` : ""}${m.payload.panel ? `  {${m.payload.panel.type}${m.payload.panel.type === "points" ? ":" + m.payload.panel.pointIds.length : ""}}` : ""}`);
      }
      seen = c.messages.length;
    }
  }
  await closeDb();
}
void main();
