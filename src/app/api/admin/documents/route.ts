import { z } from "zod";
import { LOCALES } from "@/i18n/locales";
import { adminSaveDocument, adminSetDocumentStatus } from "@/server/admin/service";
import { requireStaffApi } from "@/server/auth/staff";
import { liveOrigin } from "@/server/config";
import { body, route, uuid } from "@/server/http";
import { DOMAIN_CODES } from "@/server/workflow/definitions";

const Command = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("save"), id: uuid.nullable(), slug: z.string().trim().regex(/^[a-z0-9-]{3,60}$/, "minuscules, chiffres et tirets, 3 caractères au minimum"), locale: z.enum(LOCALES),
    domain: z.enum(DOMAIN_CODES), title: z.string().trim().min(3).max(200), content: z.string().trim().min(20, "20 caractères au minimum").max(20_000),
    simpleSummary: z.string().trim().max(1000).nullable(), isGuide: z.boolean(), sourceLabel: z.string().trim().min(3, "indiquez la source").max(200),
  }),
  z.object({ type: z.literal("status"), id: uuid, status: z.enum(["draft", "validated", "archived"]) }),
]);

export const POST = route(async (req) => {
  const staff = await requireStaffApi(["admin"]);
  const b = await body(req, Command);
  if (b.type === "status") return adminSetDocumentStatus(staff, b.id, b.status);
  const { type: _type, id, ...input } = b;
  return adminSaveDocument(staff, input, id, liveOrigin);
});
