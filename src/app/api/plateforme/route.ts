import { z } from "zod";
import { requirePlatformApi } from "@/server/auth/staff";
import { addPayment, PAY_METHODS, savePlan, subscribe } from "@/server/billing/service";
import { connectTelegram, removeChannel, saveWhatsapp } from "@/server/channels/service";
import { closeRequest, createCompany, managerFor, setActive } from "@/server/companies/service";
import { baseUrl, body, route, uuid } from "@/server/http";
import { addMember, resetMember, setMemberActive } from "@/server/space/team";
import { emailReport, generateNow, markWhatsapp, setReportSettings } from "@/server/reports/service";

const slug = z.string().max(40);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date au format AAAA-MM-JJ");
const Command = z.discriminatedUnion("type", [
  z.object({ type: z.literal("create"), name: z.string().trim().min(2, "2 caractères au minimum").max(60), contact: z.string().trim().max(200).default(""), request: uuid.optional() }),
  z.object({ type: z.literal("active"), slug, active: z.boolean() }),
  z.object({ type: z.literal("close"), id: uuid }),
  // Abonnements
  z.object({ type: z.literal("plan"), id: uuid.optional(), name: z.string().trim().min(2).max(40), price: z.number().int().min(0).max(100_000_000).nullable(),
    days: z.number().int().min(1).max(3660), trial: z.boolean(), active: z.boolean() }),
  z.object({ type: z.literal("subscribe"), slug, planId: uuid, startsOn: day.optional(), note: z.string().trim().max(500).default("") }),
  z.object({ type: z.literal("payment"), slug, amount: z.number().int().min(1, "montant invalide").max(100_000_000), method: z.enum(PAY_METHODS),
    reference: z.string().trim().max(120).default(""), paidOn: day }),
  // Rapports
  z.object({ type: z.literal("reports"), slug, frequency: z.enum(["none", "daily", "weekly"]), email: z.string().trim().max(200), phone: z.string().trim().max(30) }),
  z.object({ type: z.literal("report-now"), slug, span: z.enum(["today", "week"]) }),
  z.object({ type: z.literal("report-email"), slug, id: uuid }),
  z.object({ type: z.literal("report-whatsapp"), slug, id: uuid }),
  // Accès à l'espace de l'entreprise
  z.object({ type: z.literal("team-add"), slug, fullName: z.string().trim().min(2).max(120), email: z.string().trim().max(160), role: z.enum(["owner", "member"]) }),
  z.object({ type: z.literal("team-reset"), slug, id: uuid }),
  z.object({ type: z.literal("team-active"), slug, id: uuid, active: z.boolean() }),
  // Canaux du chat
  z.object({ type: z.literal("telegram"), slug, token: z.string().trim().max(200) }),
  z.object({ type: z.literal("whatsapp"), slug, phoneNumberId: z.string().trim().max(40), accessToken: z.string().trim().max(1000), appSecret: z.string().trim().max(200), display: z.string().trim().max(30).default("") }),
  z.object({ type: z.literal("channel-remove"), slug, kind: z.enum(["telegram", "whatsapp"]) }),
]);

/** Administration générale : chats, abonnements, rapports et canaux de chaque entreprise. */
export const POST = route(async (req) => {
  const staff = await requirePlatformApi();
  const b = await body(req, Command);
  switch (b.type) {
    case "create": return { slug: (await createCompany(staff, b)).slug };
    case "active": return setActive(staff, b.slug, b.active);
    case "close": return closeRequest(staff, b.id);
    case "plan": return savePlan(staff, b);
    case "subscribe": return subscribe(staff, b.slug, b);
    case "payment": return addPayment(staff, b.slug, b);
    case "reports": return setReportSettings(staff, b.slug, b);
    case "report-now": return generateNow(staff, b.slug, b.span, await baseUrl());
    case "report-email": return emailReport(staff, b.slug, b.id, await baseUrl());
    case "report-whatsapp": return markWhatsapp(staff, b.slug, b.id);
    case "telegram": return connectTelegram(staff, b.slug, b.token, await baseUrl());
    case "whatsapp": return saveWhatsapp(staff, b.slug, b, await baseUrl());
    case "channel-remove": return removeChannel(staff, b.slug, b.kind);
    case "team-add": return { password: await addMember(await managerFor(staff, b.slug), b) };
    case "team-reset": return { password: await resetMember(await managerFor(staff, b.slug), b.id) };
    case "team-active": return setMemberActive(await managerFor(staff, b.slug), b.id, b.active);
  }
});
