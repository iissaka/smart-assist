/** Applique les migrations sur la base configurée. Charger les variables avant : node --env-file=.env.local */
import { asSystem, closeDb } from "../src/server/db";

async function main() {
  const rows = await asSystem((tx) => tx.query<{ name: string }>("select name from schema_migrations order by name"));
  console.log(`Migrations appliquées :\n${rows.map((r) => `  ${r.name}`).join("\n")}`);
  await closeDb();
}
main().catch((e) => { console.error(e); process.exit(1); });
