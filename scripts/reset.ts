/** Remet la démonstration à zéro. Arrêtez d'abord le serveur : PGlite n'accepte qu'un processus à la fois. */
import { asSystem, closeDb } from "../src/server/db";
import { resetDemo } from "../src/server/db/seed";

async function main() {
  await asSystem(resetDemo);
  await closeDb();
  console.log("Démonstration réinitialisée.");
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
