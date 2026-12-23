import { z } from "zod";
import { requireCompanyApi } from "@/server/auth/staff";
import { body, route, uuid } from "@/server/http";
import { setLeadDone } from "@/server/space/leads";
import { spaceAnswer, spaceDismiss } from "@/server/space/service";
import { addMember, resetMember, setMemberActive } from "@/server/space/team";

const Command = z.discriminatedUnion("type", [
  z.object({ type: z.literal("answer"), question: z.string().trim().min(2).max(1000), answer: z.string().trim().min(2, "écrivez une réponse").max(2000) }),
  z.object({ type: z.literal("dismiss"), question: z.string().min(1).max(1000) }),
  z.object({ type: z.literal("lead"), id: uuid, done: z.boolean() }),
  z.object({ type: z.literal("member-add"), fullName: z.string().trim().min(2).max(120), email: z.string().trim().max(160), role: z.enum(["owner", "member"]) }),
  z.object({ type: z.literal("member-reset"), id: uuid }),
  z.object({ type: z.literal("member-active"), id: uuid, active: z.boolean() }),
]);

/** Actions de l'espace d'une entreprise. Les comptes : gérant seulement (contrôlé par le service). */
export const POST = route(async (req) => {
  const staff = await requireCompanyApi();
  const b = await body(req, Command);
  switch (b.type) {
    case "answer": return spaceAnswer(staff, b.question, b.answer);
    case "dismiss": return spaceDismiss(staff, b.question);
    case "lead": return setLeadDone(staff, b.id, b.done);
    case "member-add": return { password: await addMember(staff, b) };
    case "member-reset": return { password: await resetMember(staff, b.id) };
    case "member-active": return setMemberActive(staff, b.id, b.active);
  }
});
