import { createHmac } from "node:crypto";
import type { Staff } from "../auth/staff";
import { companyById, managerFor, type Company } from "../companies/service";
import { decryptSecret, encryptSecret, randomToken, safeEqual } from "../crypto";
import { asSystem } from "../db";
import { AppError } from "../errors";
import { audit } from "../security/audit";
import { channelAnswer, type ChannelKind } from "./reply";

export interface ChannelView { kind: ChannelKind; status: "pending" | "connected"; label: string; webhook: string; verifyToken?: string }
interface TelegramSecret { token: string; hook: string }
interface WhatsappSecret { accessToken: string; appSecret: string; verifyToken: string }
interface Row { kind: ChannelKind; status: "pending" | "connected"; public: Record<string, string>; secret: string }

// Lues à chaque appel : un serveur simulé peut les remplacer pendant les tests.
const telegramApi = () => (process.env.TELEGRAM_API_URL || "https://api.telegram.org").replace(/\/$/, "");
const whatsappApi = () => (process.env.WHATSAPP_API_URL || "https://graph.facebook.com/v21.0").replace(/\/$/, "");
export const NOT_TEXT = "Je ne lis que les messages écrits.";

const webhookOf = (base: string, kind: ChannelKind, companyId: string) => `${base}/api/canaux/${kind}/${companyId}`;

async function call(url: string, body: unknown, auth?: string): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    method: "POST", body: JSON.stringify(body), signal: AbortSignal.timeout(15_000),
    headers: { "content-type": "application/json", ...(auth ? { authorization: `Bearer ${auth}` } : {}) },
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || json.ok === false) throw new AppError("bad_request", `Le service a refusé : ${String(json.description ?? (json.error as { message?: string })?.message ?? res.status)}`.slice(0, 200));
  return json;
}

async function standardOf(s: Staff, slug: string): Promise<Company> {
  const m = await managerFor(s, slug);
  const company = await companyById(m.companyId);
  if (company.engine !== "standard") throw new AppError("bad_request", "Telegram et WhatsApp sont réservés aux chats standard. Le chat Airtel reste sur le web.");
  return company;
}

async function upsert(s: Staff, companyId: string, kind: ChannelKind, pub: Record<string, string>, secret: object, status: "pending" | "connected") {
  await asSystem(async (tx) => {
    await tx.query(`insert into company_channels (company_id, kind, public, secret, status) values ($1,$2,$3::jsonb,$4,$5)
      on conflict (company_id, kind) do update set public=excluded.public, secret=excluded.secret, status=excluded.status, created_at=now()`,
      [companyId, kind, JSON.stringify(pub), encryptSecret(JSON.stringify(secret)), status]);
    await audit(tx, { actorType: "staff", actorId: s.id, action: `channel.${kind}.save`, entity: "company", entityId: companyId });
  });
}

const rowOf = async (companyId: string, kind: ChannelKind) =>
  (await asSystem((tx) => tx.query<Row>("select kind, status, public, secret from company_channels where company_id=$1 and kind=$2", [companyId, kind])))[0] ?? null;

const viewOf = (r: Row, base: string, companyId: string): ChannelView => ({
  kind: r.kind, status: r.status, webhook: webhookOf(base, r.kind, companyId),
  label: r.kind === "telegram" ? `@${r.public.username}` : r.public.display || r.public.phoneNumberId!,
  ...(r.kind === "whatsapp" ? { verifyToken: (JSON.parse(decryptSecret(r.secret)) as WhatsappSecret).verifyToken } : {}),
});

export async function listChannels(s: Staff, slug: string, base: string): Promise<ChannelView[]> {
  const m = await managerFor(s, slug);
  const rows = await asSystem((tx) => tx.query<Row>("select kind, status, public, secret from company_channels where company_id=$1 order by kind", [m.companyId]));
  return rows.map((r) => viewOf(r, base, m.companyId));
}

/** Branche un bot créé avec @BotFather : vérifie le jeton, puis demande à Telegram d'envoyer les messages ici. */
export async function connectTelegram(s: Staff, slug: string, token: string, base: string): Promise<ChannelView> {
  const company = await standardOf(s, slug);
  token = token.trim();
  if (!/^\d{5,}:[\w-]{20,}$/.test(token)) throw new AppError("bad_request", "Ce jeton ne ressemble pas à celui donné par @BotFather.");
  if (!base.startsWith("https://")) throw new AppError("bad_request", "Telegram a besoin d'une adresse https publique. Ouvrez la console depuis l'adresse en ligne (Codespaces ou serveur).");
  const me = (await call(`${telegramApi()}/bot${token}/getMe`, {})).result as { username?: string } | undefined;
  if (!me?.username) throw new AppError("bad_request", "Telegram n'a pas reconnu ce bot.");
  const hook = randomToken();
  await call(`${telegramApi()}/bot${token}/setWebhook`, { url: webhookOf(base, "telegram", company.id), secret_token: hook, allowed_updates: ["message"], drop_pending_updates: true });
  await upsert(s, company.id, "telegram", { username: me.username }, { token, hook } satisfies TelegramSecret, "connected");
  return viewOf((await rowOf(company.id, "telegram"))!, base, company.id);
}

/** Enregistre un numéro WhatsApp Business (API Cloud de Meta). Connecté quand Meta a vérifié l'adresse. */
export async function saveWhatsapp(s: Staff, slug: string, v: { phoneNumberId: string; accessToken: string; appSecret: string; display: string }, base: string): Promise<ChannelView> {
  const company = await standardOf(s, slug);
  const phoneNumberId = v.phoneNumberId.trim(), accessToken = v.accessToken.trim(), appSecret = v.appSecret.trim();
  if (!/^\d{5,30}$/.test(phoneNumberId)) throw new AppError("bad_request", "L'identifiant du numéro est une suite de chiffres, donnée par Meta.");
  if (accessToken.length < 20 || appSecret.length < 8) throw new AppError("bad_request", "Collez le jeton d'accès et la clé secrète de l'application Meta.");
  await upsert(s, company.id, "whatsapp", { phoneNumberId, display: v.display.trim().slice(0, 30) }, { accessToken, appSecret, verifyToken: randomToken() } satisfies WhatsappSecret, "pending");
  return viewOf((await rowOf(company.id, "whatsapp"))!, base, company.id);
}

export async function removeChannel(s: Staff, slug: string, kind: ChannelKind) {
  const m = await managerFor(s, slug);
  const row = await rowOf(m.companyId, kind);
  if (!row) return;
  if (kind === "telegram") {
    const { token } = JSON.parse(decryptSecret(row.secret)) as TelegramSecret;
    await call(`${telegramApi()}/bot${token}/deleteWebhook`, {}).catch(() => undefined); // déconnecté chez nous dans tous les cas
  }
  await asSystem(async (tx) => {
    await tx.query("delete from company_channels where company_id=$1 and kind=$2", [m.companyId, kind]);
    await audit(tx, { actorType: "staff", actorId: s.id, action: `channel.${kind}.remove`, entity: "company", entityId: m.companyId });
  });
}

const liveCompany = async (companyId: string) => {
  const [c] = await asSystem((tx) => tx.query<{ ok: boolean }>("select is_active and engine='standard' as ok from companies where id=$1", [companyId]));
  return c?.ok ? companyById(companyId) : null;
};

/** Message reçu de Telegram. Faux si l'en-tête secret manque ou ne correspond pas. */
export async function telegramUpdate(companyId: string, secret: string | null, update: unknown): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/.test(companyId) || !secret) return false;
  const row = await rowOf(companyId, "telegram");
  if (!row) return false;
  const { token, hook } = JSON.parse(decryptSecret(row.secret)) as TelegramSecret;
  if (!safeEqual(hook, secret)) return false;
  const message = (update as { message?: { chat?: { id?: number }; text?: string } })?.message;
  const chatId = message?.chat?.id;
  if (chatId === undefined) return true; // autre type de mise à jour : rien à répondre
  const company = await liveCompany(companyId);
  if (!company) return true;
  const text = typeof message?.text === "string" && message.text.trim() ? await channelAnswer(company, "telegram", String(chatId), message.text) : NOT_TEXT;
  await call(`${telegramApi()}/bot${token}/sendMessage`, { chat_id: chatId, text: text.slice(0, 4000) });
  return true;
}

/** Vérification de l'adresse par Meta : renvoie le défi si le jeton correspond. */
export async function whatsappVerify(companyId: string, mode: string | null, token: string | null, challenge: string | null): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/.test(companyId) || mode !== "subscribe" || !token || !challenge) return null;
  const row = await rowOf(companyId, "whatsapp");
  if (!row || !safeEqual((JSON.parse(decryptSecret(row.secret)) as WhatsappSecret).verifyToken, token)) return null;
  await asSystem((tx) => tx.query("update company_channels set status='connected' where company_id=$1 and kind='whatsapp'", [companyId]));
  return challenge;
}

/** Messages reçus de WhatsApp. Faux si la signature de Meta (X-Hub-Signature-256) ne correspond pas. */
export async function whatsappUpdate(companyId: string, raw: string, signature: string | null): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/.test(companyId) || !signature) return false;
  const row = await rowOf(companyId, "whatsapp");
  if (!row) return false;
  const secret = JSON.parse(decryptSecret(row.secret)) as WhatsappSecret;
  if (!safeEqual(`sha256=${createHmac("sha256", secret.appSecret).update(raw).digest("hex")}`, signature)) return false;
  const company = await liveCompany(companyId);
  if (!company) return true;
  type Msg = { from?: string; type?: string; text?: { body?: string } };
  const body = JSON.parse(raw) as { entry?: { changes?: { value?: { messages?: Msg[] } }[] }[] };
  const messages = (body.entry ?? []).flatMap((e) => (e.changes ?? []).flatMap((c) => c.value?.messages ?? []));
  for (const msg of messages) {
    if (!msg.from) continue;
    const text = msg.type === "text" && msg.text?.body?.trim() ? await channelAnswer(company, "whatsapp", msg.from, msg.text.body) : NOT_TEXT;
    await call(`${whatsappApi()}/${row.public.phoneNumberId}/messages`, { messaging_product: "whatsapp", to: msg.from, type: "text", text: { body: text.slice(0, 4000) } }, secret.accessToken);
  }
  return true;
}
