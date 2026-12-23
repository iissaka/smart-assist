import { z } from "zod";
import { requireClientKey } from "@/server/auth/client";
import { eraseClientData, getReceipt, leaveFeedback, withdrawConsent } from "@/server/cases/client";
import { body, route, uuid } from "@/server/http";
import { rateLimit } from "@/server/security/rate-limit";

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("feedback"), rating: z.number().int().min(1).max(5), comment: z.string().trim().max(500).nullable() }),
  z.object({ action: z.literal("withdraw") }),
  z.object({ action: z.literal("erase") }),
]);

export const GET = route<{ id: string }>(async (_req, { id }) => getReceipt(await requireClientKey(), uuid.parse(id)));

export const POST = route<{ id: string }>(async (req, params) => {
  const key = await requireClientKey();
  await rateLimit("case-action", key, 30, 600);
  const id = uuid.parse(params.id);
  const b = await body(req, Action);
  switch (b.action) {
    case "feedback": return leaveFeedback(key, id, b.rating, b.comment);
    case "withdraw": return withdrawConsent(key, id);
    case "erase": return eraseClientData(key, id);
  }
});
