import { z } from "zod";
import { requireStaffApi } from "@/server/auth/staff";
import { createWalkIn } from "@/server/cases/staff";
import { body, route } from "@/server/http";
import { DOMAIN_CODES } from "@/server/workflow/definitions";

export const POST = route(async (req) => {
  const staff = await requireStaffApi(["agent", "supervisor"]);
  const b = await body(req, z.object({ service: z.enum(DOMAIN_CODES), summary: z.string().trim().min(3, "décrivez la demande").max(600) }));
  return { id: await createWalkIn(staff, b.service, b.summary) };
});
