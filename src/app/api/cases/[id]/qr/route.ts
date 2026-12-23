import { requireClientKey } from "@/server/auth/client";
import { caseQrSvg, getReceipt } from "@/server/cases/client";
import { baseUrl, route, uuid } from "@/server/http";

export const GET = route<{ id: string }>(async (_req, { id }) => {
  const c = await getReceipt(await requireClientKey(), uuid.parse(id));
  return new Response(await caseQrSvg(c.id, await baseUrl()), { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "private, no-store" } });
});
