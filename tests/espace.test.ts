import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authenticate, homeOf, staffFromToken, type Staff } from "@/server/auth/staff";
import { addFile, createCompany, managerFor, setActive, type Company } from "@/server/companies/service";
import { handleTurn, startConversation } from "@/server/conversation/service";
import { spaceAnswer, spaceConversation, spaceConversations, spaceDismiss, spaceHome, spaceJournal, spaceQuestions, spaceReports, spaceTrend } from "@/server/space/service";
import { addLead, purgeLeads, setLeadDone, spaceLeads } from "@/server/space/leads";
import { addMember, resetMember, setMemberActive, teamOf } from "@/server/space/team";
import { tick } from "@/server/scheduler";
import { hashPassword } from "@/server/crypto";
import { asSystem, closeDb } from "@/server/db";
import { DEMO_PASSWORD } from "@/server/db/seed/data";

const ask = async (company: Company, questions: string[]) => {
  const key = `test-${Math.random()}`;
  const conv = await startConversation(key, "fr", company);
  let last = "";
  for (const text of questions) last = (await handleTurn(key, conv.id, { type: "text", text })).messages.at(-1)!.content;
  return { id: conv.id, last };
};
const PASSWORD = "Gerant-Espace-2026";
let n = 0;
/** Compte d'entreprise créé directement en base (la création par l'équipe est testée plus bas). */
async function account(company: Company, role: "owner" | "member") {
  const email = `${role}${++n}@${company.slug}.test`;
  const hash = await hashPassword(PASSWORD);
  await asSystem((tx) => tx.query("insert into users (email, full_name, password_hash, role, company_id) values ($1,$2,$3,$4,$5)", [email, `Compte ${n}`, hash, role, company.id]));
  return email;
}

describe("espace entreprise", () => {
  let platform: Staff, a: Company, b: Company;

  beforeAll(async () => {
    platform = (await authenticate("admin@demo.local", DEMO_PASSWORD)).staff;
    a = await createCompany(platform, { name: "Boutique Alpha" });
    b = await createCompany(platform, { name: "Boutique Beta" });
  });
  afterAll(() => closeDb());
  const login = async (c: Company, role: "owner" | "member") => (await authenticate(await account(c, role), PASSWORD)).staff;

  describe("connexion", () => {
    it("un gérant et un employé arrivent sur /espace", async () => {
      for (const role of ["owner", "member"] as const) {
        const { staff } = await authenticate(await account(a, role), PASSWORD);
        expect(staff.role).toBe(role);
        expect(staff.companyId).toBe(a.id);
        expect(homeOf(staff)).toBe("/espace");
      }
      expect(homeOf(platform)).toBe("/plateforme");
      expect(homeOf({ platform: false, role: "agent" })).toBe("/agent");
    });

    it("un chat suspendu ferme l'espace : connexion refusée, session ignorée", async () => {
      const email = await account(b, "owner");
      const { token } = await authenticate(email, PASSWORD);
      expect(await staffFromToken(token)).not.toBeNull();
      await setActive(platform, b.slug, false);
      expect(await staffFromToken(token)).toBeNull();
      await expect(authenticate(email, PASSWORD)).rejects.toThrow(/Identifiants incorrects/);
      await setActive(platform, b.slug, true);
      expect(await staffFromToken(token)).not.toBeNull();
    });
  });

  describe("activité", () => {
    let owner: Staff, member: Staff, convA: string, convB: string;
    beforeAll(async () => {
      await addFile(await managerFor(platform, a.slug), "infos.txt", new TextEncoder().encode("Nos horaires\nNous sommes ouverts du lundi au samedi de 8h à 19h."));
      convA = (await ask(a, ["Quels sont vos horaires ?", "Avez-vous une piscine ?"])).id;
      convB = (await ask(b, ["Bonjour, une question pour Beta"])).id;
      owner = await login(a, "owner");
      member = await login(a, "member");
    });

    it("le tableau de bord donne les chiffres du jour, 30 jours de courbe et l'état de l'abonnement", async () => {
      const home = await spaceHome(owner);
      expect(home.company.id).toBe(a.id);
      expect(home.periods.day).toEqual({ chats: 1, questions: 2, answered: 50, missed: 1 });
      expect(home.periods.month.chats).toBe(1);
      expect(home.daily).toHaveLength(30);
      expect(home.daily.at(-1)!.chats).toBe(1);
      expect(home.top.map((t) => t.q)).toContain("Quels sont vos horaires ?");
      expect(home.sub.status).toBe("none");
      expect(home.open.questions).toBe(1);
      expect((await spaceTrend(owner)).length).toBe(12);
    });

    it("une entreprise lit ses conversations, jamais celles d'une autre", async () => {
      const list = await spaceConversations(member);
      expect(list.map((c) => c.id)).toEqual([convA]);
      expect(list[0]).toMatchObject({ questions: 2, missed: 1 });
      const own = await spaceConversation(member, convA);
      expect(own!.messages.filter((m) => m.role === "client").map((m) => m.content)).toEqual(["Quels sont vos horaires ?", "Avez-vous une piscine ?"]);
      expect(own!.messages.find((m) => m.content === "Avez-vous une piscine ?")!.unanswered).toBe(true);
      expect(await spaceConversation(owner, convB)).toBeNull();
      expect(await spaceConversation(owner, "pas-un-id")).toBeNull();
    });

    it("un employé répond à une question : le chat la retient", async () => {
      expect((await spaceQuestions(member)).map((q) => q.text)).toEqual(["Avez-vous une piscine ?"]);
      await spaceAnswer(member, "Avez-vous une piscine ?", "Non, nous n'avons pas de piscine.");
      expect(await spaceQuestions(member)).toEqual([]);
      expect((await ask(a, ["Avez-vous une piscine ?"])).last).toMatch(/pas de piscine/);
      await ask(a, ["Livrez-vous à domicile ?"]);
      await spaceDismiss(owner, "Livrez-vous à domicile ?");
      expect(await spaceQuestions(owner)).toEqual([]);
    });

    it("les rapports et le journal : le journal est réservé au gérant", async () => {
      expect(await spaceReports(owner, "https://x.test")).toEqual([]);
      const journal = await spaceJournal(owner);
      expect(journal.some((j) => j.action === "auth.login")).toBe(true);
      expect(journal.every((j) => j.who.startsWith("Compte "))).toBe(true);
      await expect(spaceJournal(member)).rejects.toThrow(/gérant/);
      await expect(spaceHome(platform)).rejects.toThrow();
    });
  });

  describe("équipe", () => {
    it("la plateforme crée le gérant ; le gérant crée un employé ; l'employé ne gère pas l'équipe", async () => {
      const first = await addMember(await managerFor(platform, a.slug), { fullName: "Awa Gérante", email: "Awa@Alpha.test", role: "owner" });
      const owner = (await authenticate("awa@alpha.test", first)).staff;
      expect(owner).toMatchObject({ role: "owner", companyId: a.id });
      const second = await addMember(owner, { fullName: "Ibrahim Employé", email: "ibrahim@alpha.test", role: "member" });
      const member = (await authenticate("ibrahim@alpha.test", second)).staff;
      const team = await teamOf(owner);
      expect(team.map((t) => t.email)).toEqual(expect.arrayContaining(["awa@alpha.test", "ibrahim@alpha.test"]));
      expect(team.find((t) => t.email === "awa@alpha.test")!.lastLogin).not.toBeNull();
      expect(team.every((t) => !t.email.endsWith(b.slug + ".test"))).toBe(true);
      await expect(addMember(member, { fullName: "Pirate", email: "pirate@alpha.test", role: "owner" })).rejects.toThrow(/gérant/);
      await expect(teamOf(member)).rejects.toThrow(/gérant/);
      await expect(addMember(owner, { fullName: "Doublon", email: "ibrahim@alpha.test", role: "member" })).rejects.toThrow(/déjà un compte/);
      await expect(addMember(owner, { fullName: "X", email: "pas-une-adresse", role: "member" })).rejects.toThrow();
      await expect(addMember(platform, { fullName: "Mauvaise cible", email: "airtel@x.test", role: "owner" })).rejects.toThrow();
    });

    it("le gérant réinitialise et désactive un compte de son entreprise, pas le sien ni celui d'une autre", async () => {
      const owner = await login(a, "owner");
      const pw = await addMember(owner, { fullName: "Mariam", email: "mariam@alpha.test", role: "member" });
      const mariam = (await authenticate("mariam@alpha.test", pw)).staff;
      const fresh = await resetMember(owner, mariam.id);
      await expect(authenticate("mariam@alpha.test", pw)).rejects.toThrow();
      expect((await authenticate("mariam@alpha.test", fresh)).staff.id).toBe(mariam.id);
      await setMemberActive(owner, mariam.id, false);
      await expect(authenticate("mariam@alpha.test", fresh)).rejects.toThrow();
      await expect(setMemberActive(owner, owner.id, false)).rejects.toThrow(/propre compte/);
      const other = await login(b, "member");
      await expect(resetMember(owner, other.id)).rejects.toThrow(/introuvable/);
      await expect(setMemberActive(owner, other.id, false)).rejects.toThrow(/introuvable/);
    });
  });

  describe("demande de rappel", () => {
    it("sans réponse, le chat propose d'être rappelé ; la demande arrive chez l'entreprise et nulle part ailleurs", async () => {
      const key = `test-${Math.random()}`;
      const conv = await startConversation(key, "fr", a);
      const view = await handleTurn(key, conv.id, { type: "text", text: "Avez-vous un parking pour les motos ?" });
      expect(view.messages.at(-1)!.payload.callback).toBe(true);
      const answered = await handleTurn(key, conv.id, { type: "text", text: "Quels sont vos horaires ?" });
      expect(answered.messages.at(-1)!.payload.callback).toBeUndefined();

      await addLead(a.slug, key, { name: "Moussa", phone: "+227 90 11 22 33", question: "Parking motos ? Rappelez au 96 55 44 33", consent: true });
      const owner = await login(a, "member");
      const [lead] = await spaceLeads(owner);
      expect(lead).toMatchObject({ name: "Moussa", phone: "+227 90 11 22 33", status: "new" });
      expect(lead!.question).not.toMatch(/96 55 44 33/);
      expect(await spaceLeads(await login(b, "owner"))).toEqual([]);
      expect((await spaceHome(owner)).open.leads).toBe(1);
      await setLeadDone(owner, lead!.id, true);
      expect((await spaceLeads(owner))[0]!.status).toBe("done");
      await expect(setLeadDone(await login(b, "owner"), lead!.id, false)).rejects.toThrow(/introuvable/);
    });

    it("refuse sans accord, au-delà de 3 par heure, sur un chat suspendu ou sur Airtel", async () => {
      const key = `test-${Math.random()}`;
      const lead = { name: "Awa", phone: "90 00 00 01", question: "", consent: true as const };
      await expect(addLead(a.slug, key, { ...lead, consent: false as unknown as true })).rejects.toThrow(/accord/);
      await expect(addLead(a.slug, key, { ...lead, phone: "pas un numéro" })).rejects.toThrow(/numéro/);
      for (let i = 0; i < 3; i++) await addLead(a.slug, key, lead);
      await expect(addLead(a.slug, key, lead)).rejects.toThrow();
      await setActive(platform, b.slug, false);
      await expect(addLead(b.slug, `test-${Math.random()}`, lead)).rejects.toThrow(/n'existe pas/);
      await setActive(platform, b.slug, true);
      await expect(addLead("airtel", `test-${Math.random()}`, lead)).rejects.toThrow(/Airtel/);
    });

    it("une demande est effacée 30 jours après", async () => {
      await asSystem((tx) => tx.query("update company_leads set created_at = now() - interval '31 days' where name='Moussa'"));
      expect((await tick()).leads).toBe(1);
      expect(await purgeLeads()).toBe(0);
      expect((await spaceLeads(await login(a, "owner"))).some((l) => l.name === "Moussa")).toBe(false);
    });
  });
});
