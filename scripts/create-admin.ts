/** Crée le premier compte administrateur hors mode démonstration. Le mot de passe passe par l'environnement, pas par la ligne de commande. */
import { hashPassword } from "../src/server/crypto";
import { asSystem, closeDb } from "../src/server/db";

async function main() {
  const { ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_NAME || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12) {
    throw new Error("Définissez ADMIN_EMAIL, ADMIN_NAME et ADMIN_PASSWORD (12 caractères minimum).");
  }
  const hash = await hashPassword(ADMIN_PASSWORD);
  await asSystem((tx) => tx.query("insert into users (email, full_name, password_hash, role, data_origin) values ($1,$2,$3,'admin','real')", [ADMIN_EMAIL.toLowerCase(), ADMIN_NAME, hash]));
  await closeDb();
  console.log("Compte administrateur créé.");
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
