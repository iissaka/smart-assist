import { cookies } from "next/headers";
import { randomToken, sha256 } from "../crypto";
import { AppError } from "../errors";
import { cookieSecure } from "./cookie";

const COOKIE = "asa_client";

/** Identité anonyme du client : un jeton aléatoire dans le navigateur, son empreinte seule en base. */
export async function clientKey(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? sha256(token) : null;
}
export async function requireClientKey(): Promise<string> {
  const key = await clientKey();
  if (!key) throw new AppError("not_found", "Aucune session trouvée sur cet appareil.");
  return key;
}
export async function ensureClientKey(): Promise<string> {
  const existing = await clientKey();
  if (existing) return existing;
  const token = randomToken();
  // En HTTPS, le cookie suit aussi le chat affiché dans le site d'une entreprise (cadre d'un autre site), rangé à part pour ce site.
  const embeddable = cookieSecure();
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: embeddable, path: "/", maxAge: 30 * 86_400, ...(embeddable ? { sameSite: "none", partitioned: true } : { sameSite: "lax" }) });
  return sha256(token);
}
