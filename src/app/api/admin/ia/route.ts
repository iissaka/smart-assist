import { z } from "zod";
import { guess } from "@/server/ai/brain";
import { LABELS } from "@/server/ai/brain/labels";
import { forget, retrain, teach } from "@/server/ai/learning";
import { requireStaffApi } from "@/server/auth/staff";
import { body, route, uuid } from "@/server/http";

const text = z.string().trim().min(1, "phrase vide").max(1000, "1000 caractères au maximum");
const Command = z.discriminatedUnion("type", [
  z.object({ type: z.literal("try"), text }),
  z.object({ type: z.literal("teach"), text, label: z.enum(LABELS).nullable() }),
  z.object({ type: z.literal("forget"), id: uuid }),
  z.object({ type: z.literal("train") }),
]);

export const POST = route(async (req) => {
  const staff = await requireStaffApi(["admin"]);
  const b = await body(req, Command);
  if (b.type === "try") return { guesses: guess(b.text).slice(0, 3) };
  if (b.type === "train") return retrain(staff);
  if (b.type === "teach") await teach(staff, b.text, b.label);
  else await forget(staff, b.id);
  return { ok: true };
});
