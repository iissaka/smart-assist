import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";

const days = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

export const config = {
  // Le jeu fictif et ses comptes publics ne sont créés que sur demande explicite, dans une base séparée.
  demoMode: process.env.DEMO_MODE === "true",
  databaseUrl: process.env.DATABASE_URL || null,
  databaseSsl: process.env.DATABASE_SSL !== "false",
  pgliteDir: process.env.PGLITE_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), ".data", process.env.DEMO_MODE === "true" ? "pg" : "reel"),
  appUrl: process.env.APP_URL?.replace(/\/$/, "") || null,
  // Modèle ouvert de rédaction, sur un serveur de l'entreprise. Vide : seule l'IA du projet répond.
  modelUrl: process.env.AI_MODEL_URL?.replace(/\/$/, "") || null,
  modelName: process.env.AI_MODEL_NAME || "qwen3",
  modelKey: process.env.AI_MODEL_KEY || null,
  // Fond de carte : images gardées sur le serveur après leur première consultation.
  mapTiles: process.env.MAP_TILES_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  mapDir: process.env.MAP_CACHE_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), ".data", "carte"),
  caseExpiryDays: days("CASE_EXPIRY_DAYS", 7),
  caseRetentionDays: days("CASE_RETENTION_DAYS", 30),
  conversationRetentionDays: days("CONVERSATION_RETENTION_DAYS", 30),
  trustProxy: process.env.TRUST_PROXY === "true",
  cronSecret: process.env.CRON_SECRET || null,
  timezone: "Africa/Niamey",
  consentPolicyVersion: "2026-12-choix-du-point",
};

/** Origine inscrite sur chaque nouvelle donnée : jamais « real » en mode démonstration. */
export const liveOrigin = config.demoMode ? ("demo_live" as const) : ("real" as const);

let secret: string | null = null;
export function appSecret(): string {
  if (secret) return secret;
  const fromEnv = process.env.APP_SECRET;
  if (fromEnv && fromEnv.length >= 32) return (secret = fromEnv);
  if (config.databaseUrl) throw new Error("APP_SECRET (32 caractères minimum) est obligatoire avec une base distante.");
  const file = path.join(/* turbopackIgnore: true */ process.cwd(), ".data", "app-secret");
  if (fs.existsSync(file)) return (secret = fs.readFileSync(file, "utf8").trim());
  fs.mkdirSync(path.dirname(file), { recursive: true });
  secret = randomBytes(32).toString("hex");
  fs.writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}
