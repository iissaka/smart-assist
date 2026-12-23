import { z } from "zod";
import { requireClientKey } from "@/server/auth/client";
import { forgetConversation, getConversation } from "@/server/conversation/service";
import { body, route, uuid } from "@/server/http";

export const GET = route<{ id: string }>(async (_req, { id }) => getConversation(await requireClientKey(), uuid.parse(id)));

export const POST = route<{ id: string }>(async (req, { id }) => {
  await body(req, z.object({ action: z.literal("erase") }));
  await forgetConversation(await requireClientKey(), uuid.parse(id));
});
