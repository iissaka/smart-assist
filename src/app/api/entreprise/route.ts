import { z } from "zod";
import { requirePlatformApi } from "@/server/auth/staff";
import { dismissQuestion, managerFor, removeFile, teachAnswer, updateLook } from "@/server/companies/service";
import { body, route, uuid } from "@/server/http";

const Command = z.discriminatedUnion("type", [
  z.object({ type: z.literal("look"), name: z.string().trim().min(2, "2 caractères au minimum").max(60), color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "couleur invalide"), contact: z.string().trim().max(200) }),
  z.object({ type: z.literal("remove"), id: uuid }),
  z.object({ type: z.literal("answer"), question: z.string().trim().min(2).max(1000), answer: z.string().trim().min(2, "écrivez une réponse").max(2000) }),
  z.object({ type: z.literal("ignore"), question: z.string().min(1).max(1000) }),
]);

/** L'entreprise réglée : ?c=slug */
const target = async (req: Request) => managerFor(await requirePlatformApi(), new URL(req.url).searchParams.get("c") ?? "");

export const POST = route(async (req) => {
  const staff = await target(req);
  const b = await body(req, Command);
  if (b.type === "look") return updateLook(staff, b);
  if (b.type === "remove") return removeFile(staff, b.id);
  if (b.type === "answer") return teachAnswer(staff, b.question, b.answer);
  return dismissQuestion(staff, b.question);
});
