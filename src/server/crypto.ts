import { createHash, createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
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
