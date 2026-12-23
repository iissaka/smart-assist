import { z } from "zod";
import { addRequest } from "@/server/companies/service";
import { body, clientIp, route } from "@/server/http";
import { rateLimit } from "@/server/security/rate-limit";

/** Demande d'un chat, depuis la page publique. */
export const POST = route(async (req) => {
  const b = await body(req, z.object({
    company: z.string().trim().min(2, "2 caractères au minimum").max(60), fullName: z.string().trim().min(2, "2 caractères au minimum").max(120),
    contact: z.string().trim().min(4, "indiquez un téléphone ou un e-mail").max(200), message: z.string().trim().max(1000).default(""),
  }));
  await rateLimit("company-request", await clientIp(), 5, 3600);
  await addRequest(b);
});
