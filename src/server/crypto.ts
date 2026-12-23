import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { appSecret } from "./config";

const scryptAsync = promisify(scrypt) as (p: string, s: Buffer, n: number) => Promise<Buffer>;
// Sans I, L, O, U, 0, 1 : évite les confusions à la lecture orale au guichet.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const randomToken = () => randomBytes(32).toString("base64url");

export const newReference = () => {
  const part = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `ASA-${part()}-${part()}`;
};

const derive = (purpose: string, id: string) => createHmac("sha256", appSecret()).update(`${purpose}:${id}`).digest();

/** Mot de passe initial : 4 groupes tirés au hasard, faciles à dicter (environ 78 bits). */
export const newPassword = () => Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")).join("-");

/** Jeton opaque du QR code : recalculable, jamais stocké en clair. */
export const qrToken = (caseId: string) => derive("qr", caseId).subarray(0, 18).toString("base64url");

export function safeEqual(a: string, b: string) {
  return timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("base64")}$${(await scryptAsync(password, salt, 64)).toString("base64")}`;
}
export async function verifyPassword(password: string, stored: string) {
  const [, salt, hash] = stored.split("$");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  return timingSafeEqual(await scryptAsync(password, Buffer.from(salt, "base64"), expected.length), expected);
}

/** Lien privé d'un rapport : identifiant + signature, recalculée à chaque lecture, jamais stockée. */
export const reportToken = (id: string) => `${id}.${derive("report", id).subarray(0, 16).toString("base64url")}`;
export function reportIdOf(token: string): string | null {
  const [id, mac] = token.split(".");
  if (!id || !mac || !/^[0-9a-f-]{36}$/.test(id)) return null;
  return safeEqual(reportToken(id), token) ? id : null;
}

/** Secrets des canaux (jeton de bot, clé Meta) : chiffrés en base, jamais renvoyés au navigateur. */
const secretKey = () => derive("secret-key", "v1");
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", secretKey(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `v1.${Buffer.concat([iv, c.getAuthTag(), data]).toString("base64url")}`;
}
export function decryptSecret(box: string): string {
  const raw = Buffer.from(box.replace(/^v1\./, ""), "base64url");
  const d = createDecipheriv("aes-256-gcm", secretKey(), raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
}
