import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authenticate, type Staff } from "@/server/auth/staff";
import { billingOverview, listPlans, savePlan, type SubStatus } from "@/server/billing/service";
import { addFile, createCompany, listCompanies, managerFor, setActive } from "@/server/companies/service";
import { handleTurn, startConversation } from "@/server/conversation/service";
import { closeDb } from "@/server/db";
import { DEMO_PASSWORD } from "@/server/db/seed/data";
import { INSTALL, installDone } from "@/components/console/install-steps";
import { labelEvery } from "@/components/space/chart-ticks";
import { platformJournal } from "@/server/platform/journal";
import { healthOf, platformHome, withHealth } from "@/server/platform/overview";
import { localDate } from "@/server/time";

describe("poste de pilotage", () => {
  let platform: Staff, agent: Staff;
  beforeAll(async () => {
    platform = (await authenticate("admin@demo.local", DEMO_PASSWORD)).staff;
    agent = (await authenticate("agent.plateau@demo.local", DEMO_PASSWORD)).staff;
  });
  afterAll(() => closeDb());

  it("donne l'état d'une entreprise, première règle qui s'applique", () => {
    const t = "2026-12-26", std = { active: true, engine: "standard" as const, files: 2, missed: 0 };
    const sub = (status: SubStatus, endsOn: string | null = null) => ({ status, endsOn });
    expect(healthOf({ ...std, active: false }, sub("expired"), t)).toEqual({ tone: "blocked", reason: "Suspendu" });
    expect(healthOf(std, sub("expired", "2026-12-20"), t)).toEqual({ tone: "blocked", reason: "Abonnement expiré" });
    expect(healthOf({ ...std, files: 0 }, sub("active", "2027-02-01"), t)).toEqual({ tone: "watch", reason: "Aucun fichier" });
    expect(healthOf(std, sub("none"), t)).toEqual({ tone: "watch", reason: "Sans abonnement" });
    expect(healthOf(std, sub("ending", "2026-12-29"), t)).toEqual({ tone: "watch", reason: "Abonnement : fin dans 3 jours" });
    expect(healthOf(std, sub("ending", "2026-12-27"), t)).toEqual({ tone: "watch", reason: "Abonnement : fin demain" });
    expect(healthOf(std, sub("ending", "2026-12-26"), t)).toEqual({ tone: "watch", reason: "Abonnement : fin aujourd'hui" });
    expect(healthOf({ ...std, missed: 5 }, sub("active", "2027-02-01"), t)).toEqual({ tone: "watch", reason: "5 questions sans réponse" });
    expect(healthOf({ ...std, missed: 4 }, sub("trial", "2027-01-05"), t)).toEqual({ tone: "ok", reason: "En ordre" });
    expect(healthOf({ active: true, engine: "visits", files: 0, missed: 0 }, sub("none"), t)).toEqual({ tone: "ok", reason: "En ordre" });
    expect(healthOf({ active: true, engine: "visits", files: 0, missed: 7 }, sub("expired"), t)).toEqual({ tone: "watch", reason: "7 questions sans réponse" });
  });

  it("résume toutes les entreprises pour l'administration générale seulement", async () => {
    const empty = await createCompany(platform, { name: "Pilotage Vide" });
    const busy = await createCompany(platform, { name: "Pilotage Actif" });
    await addFile(await managerFor(platform, busy.slug), "faq.csv", new TextEncoder().encode("Question;Réponse\nHoraires ?;De 8h à 18h\n"));
    const key = `pilotage-${Math.random()}`, conv = await startConversation(key, "fr", busy);
    await handleTurn(key, conv.id, { type: "text", text: "Quels sont vos horaires ?" });
    const home = await platformHome(platform);
    expect(home.daily).toHaveLength(30);
    expect(home.daily.at(-1)!.day).toBe(localDate());
    expect(home.daily.reduce((n, d) => n + d.chats, 0)).toBe(home.chats);
    expect(home.chats).toBeGreaterThanOrEqual(1);
    expect(home.todo.noFile).toBeGreaterThanOrEqual(1);
    expect(home.top.length).toBeLessThanOrEqual(5);
    expect(home.top.length).toBeGreaterThan(0);
    expect(home.top.every((c) => ["ok", "watch", "blocked"].includes(c.health.tone))).toBe(true);
    const lines = withHealth(await listCompanies(platform), (await billingOverview(platform)).rows, localDate());
    expect(lines.find((c) => c.slug === empty.slug)!.health.reason).toBe("Aucun fichier");
    expect(lines.find((c) => c.slug === busy.slug)!.health.reason).toBe("Sans abonnement");
    await expect(platformHome(agent)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("trace les réglages et les montre dans le journal de l'administration générale", async () => {
    const a = await createCompany(platform, { name: "Journal Alpha" }), b = await createCompany(platform, { name: "Journal Beta" });
    await addFile(await managerFor(platform, a.slug), "tarifs.csv", new TextEncoder().encode("Question;Réponse\nPrix ?;1000 F\n"));
    await setActive(platform, b.slug, false);
    const all = await platformJournal(platform);
    expect(all.find((l) => l.action === "file.add" && l.company?.slug === a.slug)).toMatchObject({ label: "Fichier ajouté", detail: "tarifs.csv", who: platform.fullName });
    expect(all.find((l) => l.action === "company.suspend")?.company?.slug).toBe(b.slug);
    expect(all.find((l) => l.action === "company.create" && l.company?.slug === a.slug)?.label).toBe("Chat créé");
    expect(all[0]!.at.getTime()).toBeGreaterThanOrEqual(all.at(-1)!.at.getTime());
    expect(all.some((l) => l.action === "auth.login")).toBe(false);
    const onlyA = await platformJournal(platform, { slug: a.slug });
    expect(onlyA.length).toBeGreaterThan(0);
    expect(onlyA.every((l) => l.company?.slug === a.slug)).toBe(true);
    expect(await platformJournal(platform, { slug: "n-existe-pas" })).toEqual([]);
    expect((await platformJournal(platform, { limit: 2 })).length).toBe(2);
    await expect(platformJournal(agent)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("coche les étapes de l'installation", () => {
    expect(installDone({ files: 0, hasLogo: false, contact: null, owners: 0, hasSubscription: false, chats: 0 })).toEqual([false, false, false, false, false]);
    expect(installDone({ files: 0, hasLogo: false, contact: "  ", owners: 0, hasSubscription: false, chats: 0 })[1]).toBe(false);
    expect(installDone({ files: 1, hasLogo: false, contact: "Accueil 90 00 00 00", owners: 1, hasSubscription: true, chats: 2 })).toEqual([true, true, true, true, true]);
    expect(installDone({ files: 0, hasLogo: true, contact: null, owners: 0, hasSubscription: false, chats: 0 })).toEqual([false, true, false, false, false]);
    expect(INSTALL.map((s) => s.label)).toEqual(["Fichiers", "Apparence", "Gérant", "Abonnement", "Lien"]);
    expect(INSTALL.map((s) => s.view)).toEqual(["fichiers", "apparence", "acces", "abonnement", "partager"]);
  });

  it("garde dans le journal les actions sans entreprise (formule) sans planter", async () => {
    const plans = await listPlans(platform);
    await savePlan(platform, { ...plans[0]! });
    expect((await platformJournal(platform)).find((l) => l.action === "plan.save")).toMatchObject({ label: "Formule enregistrée", company: null, who: platform.fullName });
  });

  it("espace les dates du graphique pour qu'elles ne se chevauchent pas sur téléphone", () => {
    expect(labelEvery(5, 20)).toBe(5); // ordinateur : 100 px entre deux dates
    expect(labelEvery(5, 9)).toBe(10); // téléphone : 45 px, trop serré, une date sur deux
    expect(labelEvery(2, 4)).toBe(14); // 12 semaines sur un écran minuscule : toujours un multiple du pas voulu
    expect(labelEvery(1, 60)).toBe(1);
  });
});
