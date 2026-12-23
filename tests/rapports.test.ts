import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { authenticate, type Staff } from "@/server/auth/staff";
import { addFile, createCompany, managerFor, type Company } from "@/server/companies/service";
import { handleTurn, startConversation } from "@/server/conversation/service";
import { decryptSecret, encryptSecret } from "@/server/crypto";
import { asSystem, closeDb } from "@/server/db";
import { DEMO_PASSWORD } from "@/server/db/seed/data";
import { computeReport, emailReport, generateNow, generateReport, listReports, markWhatsapp, reportByToken, setReportSettings, whatsappText, whatsappUrl } from "@/server/reports/service";

const BASE = "https://exemple.test";
const outbox = () => (globalThis as { __asaOutbox?: { to: string; subject: string; text: string }[] }).__asaOutbox ?? [];
const ask = async (company: Company, questions: string[], isTest = false) => {
  const key = `test-${Math.random()}`;
  const conv = await startConversation(key, "fr", company, isTest);
  for (const text of questions) await handleTurn(key, conv.id, { type: "text", text });
};

describe("rapports", () => {
  let platform: Staff, agent: Staff, company: Company;
  const slug = () => company.slug;

  beforeAll(async () => {
    platform = (await authenticate("admin@demo.local", DEMO_PASSWORD)).staff;
    agent = (await authenticate("agent.plateau@demo.local", DEMO_PASSWORD)).staff;
    company = await createCompany(platform, { name: "Salon Rapport", contact: "90 00 00 00" });
    await addFile(await managerFor(platform, company.slug), "infos.txt", new TextEncoder().encode(
      "Nos horaires\nNous sommes ouverts du lundi au samedi de 8h à 19h.\n\nPaiement\nNous acceptons les espèces et Airtel Money."));
    await ask(company, ["Quels sont vos horaires ?", "Avez-vous une piscine ?"]);
    await ask(company, ["quels sont vos horaires ?"]);
    await ask(company, ["Question de l'administration elle-même ?"], true);
  });
  afterEach(() => { delete process.env.SMTP_HOST; });
  afterAll(() => closeDb());

  it("compte les conversations et les questions, sans les essais de l'administration", async () => {
    const now = Date.now();
    const data = await computeReport(company.id, new Date(now - 3_600_000), new Date(now + 60_000));
    expect(data.chats).toBe(2);
    expect(data.questions).toBe(3);
    expect(data.answered).toBe(67);
    expect(data.missed).toEqual(["Avez-vous une piscine ?"]);
    expect(data.top[0]).toEqual({ q: "Quels sont vos horaires ?", n: 2 });
    expect(data.previous).toEqual({ chats: 0, questions: 0, answered: null });
  });

  it("une période sans conversation donne des zéros, sans part de réponses", async () => {
    const data = await computeReport(company.id, new Date("2026-01-01T00:00:00Z"), new Date("2026-01-02T00:00:00Z"));
    expect(data).toMatchObject({ chats: 0, questions: 0, answered: null, missed: [], top: [] });
  });

  it("un rapport par période, lisible par un lien privé et seulement 90 jours", async () => {
    const from = new Date("2026-12-01T00:00:00Z"), to = new Date("2026-12-02T00:00:00Z");
    const r = await generateReport(company.id, "daily", from, to, BASE);
    expect(r).not.toBeNull();
    expect(await generateReport(company.id, "daily", from, to, BASE)).toBeNull();
    const token = r!.link.slice(`${BASE}/rapport/`.length);
    expect((await reportByToken(token))?.company.name).toBe("Salon Rapport");
    expect(await reportByToken(token.slice(0, -2) + (token.endsWith("AA") ? "BB" : "AA"))).toBeNull();
    expect(await reportByToken("n'importe-quoi")).toBeNull();
    await asSystem((tx) => tx.query("update company_reports set created_at = now() - interval '91 days' where id=$1", [r!.id]));
    expect(await reportByToken(token)).toBeNull();
  });

  it("envoie le rapport par e-mail seulement si l'envoi est configuré", async () => {
    await expect(setReportSettings(agent, slug(), { frequency: "weekly", email: "a@b.ne", phone: "" })).rejects.toThrow(/administration générale/);
    await setReportSettings(platform, slug(), { frequency: "weekly", email: "gerant@salon.ne", phone: "+227 90 11 22 33" });
    const r = await generateNow(platform, slug(), "week", BASE);
    await expect(emailReport(platform, slug(), r.id, BASE)).rejects.toThrow(/E-mail non configuré/);
    process.env.SMTP_HOST = "json";
    const sent = await emailReport(platform, slug(), r.id, BASE);
    expect(sent.emailedAt).toBeInstanceOf(Date);
    const mail = outbox().at(-1)!;
    expect(mail.to).toBe("gerant@salon.ne");
    expect(mail.subject).toContain("Salon Rapport");
    expect(mail.text).toContain(r.link);
    const { settings, reports, mail: ready } = await listReports(platform, slug(), BASE);
    expect(settings).toEqual({ frequency: "weekly", email: "gerant@salon.ne", phone: "+227 90 11 22 33" });
    expect(ready).toBe(true);
    expect(reports[0]!.id).toBe(r.id);
  });

  it("prépare le message WhatsApp et note l'envoi", async () => {
    const r = await generateNow(platform, slug(), "today", BASE);
    const text = whatsappText("Salon Rapport", r, (await reportByToken(r.link.split("/rapport/")[1]!))!.data);
    expect(text).toContain("Salon Rapport");
    expect(text).toContain(r.link);
    expect(whatsappUrl("+227 90 11 22 33", "a b")).toBe("https://wa.me/22790112233?text=a%20b");
    expect((await markWhatsapp(platform, slug(), r.id)).whatsappAt).toBeInstanceOf(Date);
  });

  it("chiffre les secrets des canaux", () => {
    const box = encryptSecret("123456:ABC-secret-du-bot");
    expect(box).not.toContain("ABC-secret");
    expect(decryptSecret(box)).toBe("123456:ABC-secret-du-bot");
    expect(() => decryptSecret(box.slice(0, -4) + "AAAA")).toThrow();
  });
});
