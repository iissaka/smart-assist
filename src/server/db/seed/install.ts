import fs from "node:fs";
import path from "node:path";
import { insertCatalog, insertPoint } from ".";
import type { Tx } from "..";
import { config } from "../../config";
import { hashPassword, newPassword } from "../../crypto";
import { saveDocument, setDocumentStatus } from "../../rag/documents";
import { VALIDATED_DOCS } from "./documents";
import { PUBLIC_POINTS } from "./public-points";

const SOURCE = "Fiche conseil Airtel Smart Assist";

/**
 * Première mise en service, hors mode démonstration : aucun dossier, aucun client, aucun chiffre inventé.
 * Seulement le catalogue, les fiches du conseiller, les points publics et deux accès à remettre à l'exploitant.
 */
export async function installIfEmpty(tx: Tx) {
  const [row] = await tx.query<{ n: number }>("select count(*)::int as n from service_catalog");
  if (row!.n) return;
  await insertCatalog(tx);
  const points: Record<string, string> = {};
  for (const p of PUBLIC_POINTS) points[p.code] = await insertPoint(tx, p, "real");

  const accounts = [
    { email: process.env.ADMIN_EMAIL?.trim().toLowerCase() || "admin@smartassist.local", name: process.env.ADMIN_NAME?.trim() || "Administration", role: "admin", point: null, password: process.env.ADMIN_PASSWORD || newPassword() },
    { email: "katako@smartassist.local", name: "Guichet Katako", role: "agent", point: points["NIA-KATAKO"]!, password: newPassword() },
  ];
  let admin = "";
  for (const a of accounts) {
    const [u] = await tx.query<{ id: string }>("insert into users (email,full_name,password_hash,role,service_point_id,data_origin) values ($1,$2,$3,$4,$5,'real') returning id",
      [a.email, a.name, await hashPassword(a.password), a.role, a.point]);
    if (a.role === "admin") admin = u!.id;
  }
  await tx.query("update users set is_platform = true where role = 'admin'"); // l'administration installée gère aussi la plateforme
  for (const d of VALIDATED_DOCS) {
    const { id, flags } = await saveDocument(tx, { ...d, sourceLabel: SOURCE }, undefined, "real");
    if (flags.length) throw new Error(`Fiche suspecte : ${d.slug} (${flags.join(", ")})`);
    await setDocumentStatus(tx, id, "validated", admin);
  }

  if (config.pgliteDir.includes("://")) return;
  const file = `${config.pgliteDir}-acces.txt`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `Accès à l'espace agence (adresse : /connexion)\n\n${accounts.map((a) =>
    `${a.name}\n  Adresse e-mail : ${a.email}\n  Mot de passe   : ${a.role === "admin" && process.env.ADMIN_PASSWORD ? "celui de la variable ADMIN_PASSWORD" : a.password}\n`).join("\n")}
L'administration peut créer d'autres comptes et renouveler ces mots de passe : Paramètres, Utilisateurs.
Gardez ce fichier pour vous, puis supprimez-le.\n`, { mode: 0o600 });
  console.log(`Première mise en service. Les accès sont dans ${file}`);
}
