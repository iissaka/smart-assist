import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Mode réel : aucun jeu fictif. Les modules sont chargés après avoir retiré DEMO_MODE.
type Mods = { staff: typeof import("@/server/auth/staff"); admin: typeof import("@/server/admin/service"); db: typeof import("@/server/db"); loc: typeof import("@/server/locations/service"); conv: typeof import("@/server/conversation/service"); cases: typeof import("@/server/cases/client"); kpi: typeof import("@/server/analytics/service"); learn: typeof import("@/server/ai/learning"); brain: typeof import("@/server/ai/brain") };
let m: Mods;
let admin: Awaited<ReturnType<Mods["staff"]["authenticate"]>>["staff"];
beforeAll(async () => {
  vi.stubEnv("DEMO_MODE", "");
  vi.stubEnv("ADMIN_EMAIL", "Chef@Exemple.test");
  vi.stubEnv("ADMIN_PASSWORD", "un-mot-de-passe-long");
  vi.resetModules();
  m = { staff: await import("@/server/auth/staff"), admin: await import("@/server/admin/service"), db: await import("@/server/db"), loc: await import("@/server/locations/service"), conv: await import("@/server/conversation/service"), cases: await import("@/server/cases/client"), kpi: await import("@/server/analytics/service"), learn: await import("@/server/ai/learning"), brain: await import("@/server/ai/brain") };
  admin = (await m.staff.authenticate("chef@exemple.test", "un-mot-de-passe-long")).staff;
});
afterAll(async () => { await m.db.closeDb(); vi.unstubAllEnvs(); });

describe("mode réel", () => {
  it("démarre sans aucun dossier ni compte de démonstration", async () => {
    const [n] = await m.db.asSystem((tx) => tx.query<Record<string, number>>(`select (select count(*)::int from visit_cases) as cases, (select count(*)::int from conversations) as conversations,
      (select count(*)::int from users where email like '%demo%') as demo, (select count(*)::int from service_points where data_origin <> 'real') as fictional, (select count(*)::int from knowledge_documents where source_label ilike '%démo%') as docs`));
    expect(n).toEqual({ cases: 0, conversations: 0, demo: 0, fictional: 0, docs: 0 });
  });
  it("ne propose que des points publics sourcés, sans horaire présenté comme vérifié", async () => {
    const points = await m.loc.listPoints();
    expect(points.length).toBeGreaterThanOrEqual(8);
    for (const p of points) {
      expect(p.hoursSource).toContain("OpenStreetMap");
      expect(p.hours.reliability).not.toBe("verified");
      expect(p.acceptsCases).toBe(true);
    }
  });
  it("mène un client jusqu'au point réel le plus proche et compte une vraie visite", async () => {
    const c = await m.conv.startConversation("reel", "fr");
    await m.conv.handleTurn("reel", c.id, { type: "text", text: "Je veux parler à un agent dans une agence" });
    const near = await m.conv.handleTurn("reel", c.id, { type: "position", lat: 13.5208, lng: 2.1003 });
    const panel = near.messages.at(-1)!.payload.panel as { points: { id: string; code: string }[] };
    expect(panel.points.map((p) => p.code)).toEqual(["NIA-KATAKO", "NIA-SIEGE"]);
    const done = await m.cases.submitIfReady("reel", await m.conv.handleTurn("reel", c.id, { type: "point", pointId: panel.points[0]!.id }));
    expect(done.stage).toBe("submitted");
    expect(await m.kpi.getKpis(admin, { origin: "real" })).toMatchObject({ waiting: 1, origins: { real: 1, seed: 0, demoLive: 0 } });
  });
  it("annonce la fermeture habituelle à 20 h sans inventer l'heure d'ouverture", async () => {
    const dosso = (await m.loc.listPoints()).find((p) => p.code === "DOSSO")!;
    expect(dosso.hours).toMatchObject({ usualCloses: "20:00", reliability: "unknown", until: null });
    expect(dosso.ranges).toEqual([]);
  });
  it("se sert de la position en direct sans la redemander ni l'enregistrer", async () => {
    const c = await m.conv.startConversation("direct", "fr");
    const r = await m.conv.handleTurn("direct", c.id, { type: "text", text: "Je veux parler à un agent" }, { lat: 13.521987, lng: 2.099123, accuracy: 12 });
    const last = r.messages.at(-1)!;
    expect(last.content).toContain("Je vous situe près de Plateau");
    expect(last.payload.panel).toMatchObject({ type: "points", shared: true });
    const dump = await m.db.asSystem((tx) => tx.query("select m.*, c.state from messages m join conversations c on c.id=m.conversation_id where c.id=$1", [c.id]));
    expect(JSON.stringify(dump)).not.toMatch(/13\.521987|2\.099123/);
  });
  it("apprend des corrections de l'agence, garde le résultat et le reprend au démarrage", async () => {
    const phrase = "le machin de la famille a zappé";
    const c = await m.conv.startConversation("apprend", "fr");
    await m.conv.handleTurn("apprend", c.id, { type: "text", text: phrase });
    expect((await m.learn.learningState(admin)).doubts.map((d) => d.text)).toContain(phrase);
    const before = m.brain.guess(phrase).find((g) => g.label === "connectivity")!.p;
    await m.learn.teach(admin, phrase, "connectivity");
    expect((await m.learn.learningState(admin)).doubts.map((d) => d.text)).not.toContain(phrase);
    const r = await m.learn.retrain(admin);
    expect(r).toMatchObject({ accepted: true, learned: 1 });
    expect(r.control).toBeGreaterThanOrEqual(0.83);
    const after = m.brain.guess(phrase)[0]!;
    expect(after.label).toBe("connectivity");
    expect(after.p).toBeGreaterThan(before);
    m.brain.setBrain(null);
    await m.learn.loadBrain();
    expect(m.brain.brainInfo().learned).toBe(1);
    expect(m.brain.guess(phrase)[0]!.label).toBe("connectivity");
    await expect(m.learn.retrain({ ...admin, role: "agent" })).rejects.toThrow(/administration/);
  }, 120_000);
  it("l'administration crée, renouvelle et désactive un compte ; un agent ne le peut pas", async () => {
    const point = (await m.loc.listPoints()).find((p) => p.code === "DOSSO")!;
    const user = { fullName: "Agent Dosso", email: "dosso@exemple.test", role: "agent" as const, pointId: point.id };
    const first = await m.admin.createUser(admin, user);
    const { staff: agent, token } = await m.staff.authenticate(user.email, first);
    expect(agent.pointId).toBe(point.id);
    await expect(m.admin.createUser(admin, user)).rejects.toThrow(/déjà un compte/);
    await expect(m.admin.createUser(agent, { ...user, email: "x@exemple.test" })).rejects.toThrow(/administration/);
    const second = await m.admin.resetPassword(admin, agent.id);
    await expect(m.staff.authenticate(user.email, first)).rejects.toThrow();
    expect(await m.staff.staffFromToken(token)).toBeNull();
    await m.staff.authenticate(user.email, second);
    await m.admin.setUserActive(admin, agent.id, false);
    await expect(m.staff.authenticate(user.email, second)).rejects.toThrow();
    await expect(m.admin.setUserActive(admin, admin.id, false)).rejects.toThrow(/propre compte/);
  });
});
