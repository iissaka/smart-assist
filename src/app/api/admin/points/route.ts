import { z } from "zod";
import { requireStaffApi } from "@/server/auth/staff";
import { liveOrigin } from "@/server/config";
import { body, route, uuid } from "@/server/http";
import { savePoint } from "@/server/locations/service";
import { DOMAIN_CODES } from "@/server/workflow/definitions";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "heure attendue au format HH:MM");
const date = z.iso.date("date invalide");
const Point = z.object({
  id: uuid.nullable(),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,20}$/, "3 à 20 lettres, chiffres ou tirets"),
  name: z.string().trim().min(3, "3 caractères au minimum").max(120), kind: z.enum(["agence", "point_agree", "revendeur"]), capabilitiesConfirmed: z.boolean(),
  city: z.string().trim().min(2, "ville obligatoire").max(80), district: z.string().trim().max(80), address: z.string().trim().max(200),
  lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), phone: z.string().trim().max(60).nullable(),
  hoursStatus: z.enum(["verified", "unverified", "unknown"]), hoursVerifiedAt: date.nullable(), hoursSource: z.string().trim().max(200).nullable(), usualCloses: time.nullable(), isActive: z.boolean(), isPublic: z.boolean(),
  services: z.array(z.enum(DOMAIN_CODES)).transform((s) => [...new Set(s)]),
  ranges: z.array(z.object({ weekday: z.number().int().min(1).max(7), opens: time, closes: time }).refine((r) => r.closes > r.opens, "la fermeture doit suivre l'ouverture")).max(21),
  exceptions: z.array(z.object({ date, isClosed: z.boolean(), opens: time.nullable(), closes: time.nullable(), reason: z.string().trim().max(120), isConfirmed: z.boolean() })
    .refine((e) => e.isClosed || (e.opens && e.closes && e.closes > e.opens), "horaires exceptionnels incomplets")).max(60),
})
  .refine((p) => p.hoursStatus !== "verified" || p.hoursVerifiedAt, { path: ["hoursVerifiedAt"], message: "indiquez la date de vérification des horaires" })
  .refine((p) => !p.isPublic || (p.hoursSource?.length ?? 0) >= 5, { path: ["hoursSource"], message: "citez la source publique" })
  .refine((p) => new Set(p.exceptions.map((e) => e.date)).size === p.exceptions.length, { path: ["exceptions"], message: "une seule exception par date" })
  .refine((p) => p.ranges.every((a, i) => p.ranges.every((b, j) => i === j || a.weekday !== b.weekday || a.closes <= b.opens || b.closes <= a.opens)), { path: ["ranges"], message: "des plages horaires se chevauchent" });

export const POST = route(async (req) => {
  const staff = await requireStaffApi(["admin"]);
  const { id, ...input } = await body(req, Point);
  return { id: await savePoint({ kind: "staff", userId: staff.id, role: staff.role, pointId: staff.pointId, companyId: staff.companyId }, input, id, liveOrigin) };
});
