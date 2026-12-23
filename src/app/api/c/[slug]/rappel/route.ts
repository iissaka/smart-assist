import { z } from "zod";
import { ensureClientKey } from "@/server/auth/client";
import { body, clientIp, route } from "@/server/http";
import { rateLimit } from "@/server/security/rate-limit";
import { addLead } from "@/server/space/leads";

const Lead = z.object({
  name: z.string().trim().min(2, "indiquez votre nom").max(80),
  phone: z.string().trim().min(6, "numéro trop court").max(20),
  question: z.string().max(1000).default(""),
  consent: z.literal(true, "cochez la case d'accord"),
});

/** Demande de rappel laissée depuis le chat d'une entreprise. */
export const POST = route<{ slug: string }>(async (req, { slug }) => {
  const v = await body(req, Lead);
  await rateLimit("lead-ip", await clientIp(), 20, 3600);
  await addLead(slug, await ensureClientKey(), v);
  return { ok: true };
});
