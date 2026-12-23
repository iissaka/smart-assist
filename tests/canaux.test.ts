import { createHmac } from "node:crypto";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { authenticate, type Staff } from "@/server/auth/staff";
import { connectTelegram, listChannels, removeChannel, saveWhatsapp, telegramUpdate, whatsappUpdate, whatsappVerify } from "@/server/channels/service";
import { addFile, AIRTEL, createCompany, managerFor, type Company } from "@/server/companies/service";
import { asSystem, closeDb } from "@/server/db";
import { DEMO_PASSWORD } from "@/server/db/seed/data";

const BASE = "https://chat.exemple.test";
const BOT = "123456:AAH-faux-jeton-de-bot-pour-les-tests";
interface Hit { path: string; body: Record<string, unknown>; auth: string | undefined }
let hits: Hit[] = [];
let server: Server;

/** Faux Telegram et faux WhatsApp : répondent comme les vrais services et gardent chaque appel. */
const fake = () => new Promise<number>((resolve) => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      hits.push({ path: req.url ?? "", body: raw ? JSON.parse(raw) : {}, auth: req.headers.authorization });
      const result = req.url?.endsWith("/getMe") ? { id: 1, is_bot: true, username: "salon_test_bot" } : true;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(req.url?.startsWith("/wa/") ? { messages: [{ id: "wamid.1" }] } : { ok: true, result }));
    });
  }).listen(0, "127.0.0.1", () => resolve((server.address() as { port: number }).port));
});

describe("canaux du chat", () => {
  let platform: Staff, company: Company;
  const sent = (suffix: string) => hits.filter((h) => h.path.endsWith(suffix));

  beforeAll(async () => {
    const port = await fake();
    process.env.TELEGRAM_API_URL = `http://127.0.0.1:${port}/tg`;
    process.env.WHATSAPP_API_URL = `http://127.0.0.1:${port}/wa`;
    platform = (await authenticate("admin@demo.local", DEMO_PASSWORD)).staff;
    company = await createCompany(platform, { name: "Salon Canal", contact: "90 00 00 00" });
    await addFile(await managerFor(platform, company.slug), "infos.txt", new TextEncoder().encode(
      "Nos horaires\nNous sommes ouverts du lundi au samedi de 8h à 19h."));
  });
  beforeEach(() => { hits = []; });
  afterAll(async () => { server.close(); await closeDb(); });

  it("Telegram : vérifie le bot, enregistre le webhook avec un secret, répond avec les fichiers", async () => {
    await expect(connectTelegram(platform, company.slug, BOT, "http://localhost:3000")).rejects.toThrow(/https publique/);
    const view = await connectTelegram(platform, company.slug, BOT, BASE);
    expect(view).toMatchObject({ kind: "telegram", status: "connected", label: "@salon_test_bot", webhook: `${BASE}/api/canaux/telegram/${company.id}` });
    const hook = sent("/setWebhook")[0]!;
    expect(hook.path).toBe(`/tg/bot${BOT}/setWebhook`);
    expect(hook.body.url).toBe(view.webhook);
    const secret = String(hook.body.secret_token);
    expect(secret.length).toBeGreaterThan(30);

    const update = { update_id: 1, message: { message_id: 1, chat: { id: 4242 }, text: "Quels sont vos horaires ?" } };
    expect(await telegramUpdate(company.id, "mauvais-secret", update)).toBe(false);
    expect(await telegramUpdate(company.id, null, update)).toBe(false);
    expect(sent("/sendMessage")).toHaveLength(0);

    expect(await telegramUpdate(company.id, secret, update)).toBe(true);
    const [reply] = sent("/sendMessage");
    expect(reply!.body.chat_id).toBe(4242);
    expect(String(reply!.body.text)).toMatch(/8h à 19h/);
    expect(String(reply!.body.text)).not.toMatch(/\*\*/);

    await telegramUpdate(company.id, secret, { update_id: 2, message: { message_id: 2, chat: { id: 4242 }, photo: [{}] } });
    expect(sent("/sendMessage").at(-1)!.body.text).toBe("Je ne lis que les messages écrits.");
  });

  it("une discussion garde sa conversation ; /start en ouvre une nouvelle", async () => {
    const count = async () => (await asSystem((tx) => tx.query<{ n: number }>("select count(*)::int as n from conversations where company_id=$1", [company.id])))[0]!.n;
    expect(await count()).toBe(1);
    await connectTelegram(platform, company.slug, BOT, BASE); // nouveau secret à chaque branchement
    const secret = String(sent("/setWebhook")[0]!.body.secret_token);
    await telegramUpdate(company.id, secret, { message: { chat: { id: 4242 }, text: "Et le samedi ?" } });
    expect(await count()).toBe(1);
    await telegramUpdate(company.id, secret, { message: { chat: { id: 4242 }, text: "/start" } });
    expect(await count()).toBe(2);
    expect(String(sent("/sendMessage").at(-1)!.body.text)).toMatch(/Salon Canal/);
  });

  it("WhatsApp : vérification Meta, signature contrôlée, réponse par l'API", async () => {
    const saved = await saveWhatsapp(platform, company.slug, { phoneNumberId: "1098765", accessToken: "EAAG-jeton-secret-meta", appSecret: "cle-app-meta", display: "+227 90 11 22 33" }, BASE);
    expect(saved).toMatchObject({ kind: "whatsapp", status: "pending", webhook: `${BASE}/api/canaux/whatsapp/${company.id}` });
    expect(await whatsappVerify(company.id, "subscribe", "faux", "123")).toBeNull();
    expect(await whatsappVerify(company.id, "subscribe", saved.verifyToken!, "123")).toBe("123");
    expect((await listChannels(platform, company.slug, BASE)).find((c) => c.kind === "whatsapp")!.status).toBe("connected");

    const payload = (msg: object) => JSON.stringify({ object: "whatsapp_business_account", entry: [{ changes: [{ value: { messages: [msg] } }] }] });
    const sign = (raw: string) => `sha256=${createHmac("sha256", "cle-app-meta").update(raw).digest("hex")}`;
    const raw = payload({ from: "22790112233", id: "wamid.in", type: "text", text: { body: "Quels sont vos horaires ?" } });
    expect(await whatsappUpdate(company.id, raw, "sha256=faux")).toBe(false);
    expect(await whatsappUpdate(company.id, raw, null)).toBe(false);
    expect(hits).toHaveLength(0);
    expect(await whatsappUpdate(company.id, raw, sign(raw))).toBe(true);
    const [out] = sent("/1098765/messages");
    expect(out!.auth).toBe("Bearer EAAG-jeton-secret-meta");
    expect(out!.body).toMatchObject({ messaging_product: "whatsapp", to: "22790112233", type: "text" });
    expect(JSON.stringify(out!.body.text)).toMatch(/8h à 19h/);

    const image = payload({ from: "22790112233", id: "wamid.img", type: "image", image: {} });
    await whatsappUpdate(company.id, image, sign(image));
    expect(sent("/1098765/messages").at(-1)!.body.text).toEqual({ body: "Je ne lis que les messages écrits." });
  });

  it("ne montre jamais les secrets, refuse le chat Airtel, et se déconnecte", async () => {
    const all = JSON.stringify(await listChannels(platform, company.slug, BASE));
    expect(all).not.toContain(BOT);
    expect(all).not.toContain("EAAG-jeton-secret-meta");
    expect(all).not.toContain("cle-app-meta");
    const stored = JSON.stringify(await asSystem((tx) => tx.query("select * from company_channels")));
    expect(stored).not.toContain("EAAG-jeton-secret-meta");
    expect(stored).not.toContain(BOT);
    await expect(connectTelegram(platform, "airtel", BOT, BASE)).rejects.toThrow(/chats standard/);
    expect(AIRTEL).toBeTruthy();
    await removeChannel(platform, company.slug, "telegram");
    expect(sent("/deleteWebhook")).toHaveLength(1);
    expect((await listChannels(platform, company.slug, BASE)).map((c) => c.kind)).toEqual(["whatsapp"]);
    expect(await telegramUpdate(company.id, "x", { message: { chat: { id: 1 }, text: "?" } })).toBe(false);
  });
});
