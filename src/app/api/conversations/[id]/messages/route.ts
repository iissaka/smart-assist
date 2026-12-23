import { z } from "zod";
import { requireClientKey } from "@/server/auth/client";
import { submitIfReady } from "@/server/cases/client";
import { handleTurn } from "@/server/conversation/service";
import { body, route, uuid } from "@/server/http";
import { rateLimit } from "@/server/security/rate-limit";
import { ACTIONS } from "@/server/workflow/engine";

const Turn = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string().trim().min(1, "message vide").max(1000, "1000 caractères au maximum") }),
  z.object({ type: z.literal("option"), value: z.string().max(40) }),
  z.object({ type: z.literal("action"), action: z.enum(ACTIONS), value: z.string().max(40).optional() }),
  z.object({ type: z.literal("point"), pointId: uuid }),
  z.object({ type: z.literal("position"), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracy: z.number().min(0).max(1e7).optional() }),
]);

const Here = z.object({ here: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracy: z.number().min(0).max(1e7).optional() }).optional() });

export const POST = route<{ id: string }>(async (req, { id }) => {
  const key = await requireClientKey();
  await rateLimit("chat", key, 40, 60);
  const { here, ...input } = await body(req, Here.and(Turn));
  const conv = await handleTurn(key, uuid.parse(id), input, here);
  if (conv.stage === "review") await rateLimit("case-create", key, 10, 3600);
  return submitIfReady(key, conv);
});
