import { z } from "zod";
import { requireStaffApi } from "@/server/auth/staff";
import { addNote, applyAction, setChecklistItem } from "@/server/cases/staff";
import { CASE_ACTIONS, OUTCOMES } from "@/server/cases/status";
import { body, route, uuid } from "@/server/http";

const Command = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("action"), action: z.enum(CASE_ACTIONS), message: z.string().max(1000).optional(), outcome: z.enum(OUTCOMES).optional(),
    reason: z.string().max(1000).optional(), recollectMinutes: z.number().int().min(0).max(240).nullable().optional(),
  }),
  z.object({ type: z.literal("checklist"), itemId: uuid, done: z.boolean() }),
  z.object({ type: z.literal("note"), body: z.string().trim().min(1, "note vide").max(2000) }),
]);

export const POST = route<{ id: string }>(async (req, params) => {
  const staff = await requireStaffApi(["agent", "supervisor"]);
  const id = uuid.parse(params.id);
  const b = await body(req, Command);
  switch (b.type) {
    case "action": return applyAction(staff, id, b);
    case "checklist": return setChecklistItem(staff, id, b.itemId, b.done);
    case "note": return addNote(staff, id, b.body);
  }
});
