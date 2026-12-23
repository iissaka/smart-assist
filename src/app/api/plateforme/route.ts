import { z } from "zod";
import { requirePlatformApi } from "@/server/auth/staff";
import { closeRequest, createCompany, setActive } from "@/server/companies/service";
import { body, route, uuid } from "@/server/http";

const Command = z.discriminatedUnion("type", [
  z.object({ type: z.literal("create"), name: z.string().trim().min(2, "2 caractères au minimum").max(60), contact: z.string().trim().max(200).default(""), request: uuid.optional() }),
  z.object({ type: z.literal("active"), slug: z.string().max(40), active: z.boolean() }),
  z.object({ type: z.literal("close"), id: uuid }),
]);

/** Administration générale : installer un chat, le suspendre, classer une demande. */
export const POST = route(async (req) => {
  const staff = await requirePlatformApi();
  const b = await body(req, Command);
  if (b.type === "create") return { slug: (await createCompany(staff, b)).slug };
  if (b.type === "active") return setActive(staff, b.slug, b.active);
  return closeRequest(staff, b.id);
});
