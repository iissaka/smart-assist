import { z } from "zod";
import { createUser, resetPassword, setUserActive } from "@/server/admin/service";
import { requireStaffApi } from "@/server/auth/staff";
import { body, route, uuid } from "@/server/http";

const Command = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("create"), fullName: z.string().trim().min(3, "3 caractères au minimum").max(120), email: z.string().trim().toLowerCase().max(200).pipe(z.email("adresse invalide")),
    role: z.enum(["agent", "supervisor", "admin"]), pointId: uuid.nullable(),
  }).refine((u) => u.role === "admin" || u.pointId, { path: ["pointId"], message: "choisissez un point de service" }),
  z.object({ type: z.literal("reset"), id: uuid }),
  z.object({ type: z.literal("active"), id: uuid, active: z.boolean() }),
]);

export const POST = route(async (req) => {
  const staff = await requireStaffApi(["admin"]);
  const b = await body(req, Command);
  if (b.type === "create") return { password: await createUser(staff, { ...b, pointId: b.role === "admin" ? null : b.pointId }) };
  if (b.type === "reset") return { password: await resetPassword(staff, b.id) };
  await setUserActive(staff, b.id, b.active);
  return { password: null };
});
