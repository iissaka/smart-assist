import { z } from "zod";
import { LOCALES } from "@/i18n/locales";
import { clientKey, ensureClientKey } from "@/server/auth/client";
import { currentStaff } from "@/server/auth/staff";
import { companyBySlug } from "@/server/companies/service";
import { listConversations, startConversation } from "@/server/conversation/service";
import { AppError } from "@/server/errors";
import { body, clientIp, route } from "@/server/http";
import { rateLimit } from "@/server/security/rate-limit";

const find = async (slug: string) => {
  const company = await companyBySlug(slug);
  if (!company) throw new AppError("not_found", "Ce chat n'existe pas.");
  return company;
};

/** Essai de l'administration elle-même : hors des chiffres de l'entreprise. */
const isTest = async (companyId: string) => { const s = await currentStaff(); return !!s && (s.platform || s.companyId === companyId); };

/** Historique de ce navigateur, pour une entreprise. */
export const GET = route(async (req) => {
  const company = await find(new URL(req.url).searchParams.get("entreprise") ?? "");
  const key = await clientKey();
  return key ? listConversations(key, company.id) : [];
});

export const POST = route(async (req) => {
  const { locale, company } = await body(req, z.object({ locale: z.enum(LOCALES), company: z.string().max(40).default("airtel") }));
  const found = await find(company);
  const key = await ensureClientKey();
  await rateLimit("conversation-start", key, 20, 600);
  await rateLimit("conversation-start-ip", await clientIp(), 300, 600);
  return startConversation(key, locale, found, await isTest(found.id));
});
