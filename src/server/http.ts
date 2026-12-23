import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { config } from "./config";
import { AppError } from "./errors";

/** Enveloppe commune des routes : contrôle d'origine (CSRF), erreurs uniformes, aucune fuite de détail technique. */
export function route<P = Record<string, never>>(handler: (req: Request, params: P) => Promise<unknown>) {
  return async (req: Request, ctx: { params: Promise<P> }) => {
    try {
      if (req.method !== "GET") assertSameOrigin(req);
      const out = await handler(req, await ctx.params);
      return out instanceof Response ? out : NextResponse.json(out ?? { ok: true });
    } catch (e) {
      if (e instanceof AppError) return fail(e.code, e.message, e.status);
      if (e instanceof z.ZodError) {
        const i = e.issues[0];
        return fail("bad_request", `Donnée invalide${i?.path.length ? ` (${i.path.join(".")})` : ""} : ${i?.message ?? ""}`, 400);
      }
      console.error("[api]", req.method, new URL(req.url).pathname, e instanceof Error ? e.message : "erreur");
      return fail("internal", "Une erreur est survenue de notre côté. Réessayez dans un instant.", 500);
    }
  };
}
const fail = (code: string, message: string, status: number) => NextResponse.json({ error: { code, message } }, { status });

function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const site = req.headers.get("sec-fetch-site");
  const allowed = origin
    ? URL.canParse(origin) && (new URL(origin).host === req.headers.get("host") || origin === config.appUrl)
    : site === null || site === "same-origin" || site === "none";
  if (!allowed) throw new AppError("forbidden", "Requête refusée : origine non autorisée.");
}

export async function body<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  const raw = await req.text();
  if (raw.length > 100_000) throw new AppError("bad_request", "Contenu trop volumineux.");
  let json: unknown;
  try {
    json = JSON.parse(raw || "{}");
  } catch {
    throw new AppError("bad_request", "Format de requête invalide.");
  }
  return schema.parse(json);
}

export async function clientIp() {
  const h = await headers();
  return (config.trustProxy && h.get("x-forwarded-for")?.split(",")[0]?.trim()) || "direct";
}
export async function baseUrl() {
  if (config.appUrl) return config.appUrl;
  const h = await headers();
  return `${(config.trustProxy && h.get("x-forwarded-proto")) || "http"}://${h.get("host") ?? "localhost:3000"}`;
}
export const uuid = z.uuid({ error: "identifiant invalide" });

/** Fichier envoyé par formulaire, sous le nom « fichier ». */
export async function upload(req: Request, max: number, tooBig: string): Promise<{ name: string; bytes: Uint8Array } | null> {
  if (Number(req.headers.get("content-length") ?? 0) > max + 20_000) throw new AppError("bad_request", tooBig);
  const file = (await req.formData().catch(() => null))?.get("fichier");
  if (!(file instanceof File) || !file.size) return null;
  if (file.size > max) throw new AppError("bad_request", tooBig);
  return { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
}
