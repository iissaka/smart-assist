import { z } from "zod";
import { requireStaffApi } from "@/server/auth/staff";
import { lookupCase } from "@/server/cases/staff";
import { AppError } from "@/server/errors";
import { body, route } from "@/server/http";
import { rateLimit } from "@/server/security/rate-limit";

/** Accepte une référence saisie ou le contenu brut d'un QR code scanné. */
export const POST = route(async (req) => {
  const staff = await requireStaffApi(["agent", "supervisor", "admin"]);
  await rateLimit("lookup", staff.id, 30, 300);
  const { value } = await body(req, z.object({ value: z.string().trim().min(4).max(300) }));
  if (value.includes("/")) {
    const token = /\/q\/([A-Za-z0-9_-]{24})$/.exec(value)?.[1];
    if (!token) throw new AppError("bad_request", "Ce QR code n'est pas celui d'un dossier de visite.");
    return { id: await lookupCase(staff, { token }) };
  }
  return { id: await lookupCase(staff, { reference: value }) };
});
