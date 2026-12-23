import { describe, expect, it } from "vitest";
import { understandLocally } from "@/server/ai/nlu";
import { advance, initialState, type ConvState, type EngineInput } from "@/server/workflow/engine";
import { buildCaseContent } from "@/server/cases/content";
import { blockedReason, closableOutcomes } from "@/server/cases/status";
import { DOMAINS } from "@/server/workflow/definitions";

const text = (t: string): EngineInput => ({ type: "text", text: t, nlu: understandLocally(t) });
const play = (inputs: EngineInput[], s: ConvState = initialState()) => {
  let directives: string[] = [];
  for (const i of inputs) { const r = advance(s, i); s = r.state; directives = r.directives.map((d) => d.kind); }
  return { s, directives };
};

describe("parcours identification SIM", () => {
  const start = text("J'ai acheté ma SIM à un vendeur ambulant et je crois qu'elle est à son nom");
  it("ne redemande pas ce que le client a déjà dit", () => {
    const { s } = play([start]);
    expect(s.domain).toBe("sim_identification");
    expect(s.slots.acquisition).toBe("street");
    expect(s.pending).toBe("id_requested");
  });
  it("conseille, puis propose une visite, sans jamais l'imposer", () => {
    const { s, directives } = play([start, text("non, il n'a rien demandé"), text("oui ça marche"), text("oui")]);
    expect(s.slots).toEqual({ acquisition: "street", id_requested: "no", line_works: "yes", has_id: "yes" });
    expect(directives).toEqual(["tell", "document", "caveat", "ask_area"]);
    expect(play([{ type: "action", action: "decline_visit" }], s).s.stage).toBe("open");
  });
  it("répond à une question en cours de route puis reprend le fil", () => {
    const { s, directives } = play([start, text("Pourquoi faut-il une pièce d'identité ?")]);
    expect(directives).toEqual(["answer", "say", "ask"]);
    expect(s.pending).toBe("id_requested");
  });
  it("envoie lui-même le point le plus proche dès que le quartier est connu", () => {
    const { s } = play([start, text("non"), text("oui"), text("oui")]);
    expect(s.stage).toBe("locate");
    expect(play([text("Je suis à Yantala")], s).directives).toEqual(["nearby"]);
    expect(play([{ type: "position", at: { lat: 13.52, lng: 2.1 }, accuracy: 20 }], s).directives).toEqual(["nearby"]);
    expect(play([text("près de chez ma tante")], s).directives).toEqual(["area_unknown"]);
    expect(play([text("Yantala, merci")], s).directives).toEqual(["nearby"]);
    const listed = { ...s, nearby: { pointIds: ["a", "b"], place: "Yantala", shared: false } };
    expect(play([text("le deuxième")], listed).s).toMatchObject({ stage: "review", pointId: "b" });
    expect(play([text("non merci")], s).s.stage).toBe("open");
    expect(play([text("Pourquoi faut-il une pièce d'identité ?")], s).directives).toContain("answer");
  });
  it("passe par le choix du point et la relecture avant tout envoi", () => {
    const { s, directives } = play([start, { type: "action", action: "start_visit" }, { type: "point", pointId: "p1" }]);
    expect(s.stage).toBe("review");
    expect(directives).toContain("review");
  });
  it("sépare déclaré, expliqué, à vérifier et réservé à l'agent", () => {
    const { s } = play([start, text("non"), text("par moments"), text("oui")]);
    const c = buildCaseContent(s, "fr");
    expect(c.details.declared).toContain("Carte SIM achetée auprès d'un vendeur ambulant");
    expect(c.details.toVerify.join()).toContain("Nom sous lequel la ligne est réellement enregistrée");
    expect(c.details.agentOnly.length).toBeGreaterThan(0);
    expect(c.priority).toBe("elevated");
    expect(c.priorityReason).toContain("déclare");
  });
});

describe("conclusions adaptées aux réponses", () => {
  const conclusion = (inputs: EngineInput[]) => play(inputs);
  it("ne renvoie pas en agence une SIM achetée en agence, avec pièce, qui fonctionne", () => {
    const { s, directives } = conclusion([text("Je veux vérifier l'identification de ma SIM"), { type: "option", value: "agency" }, { type: "option", value: "yes" }, { type: "option", value: "yes" }, { type: "option", value: "yes" }]);
    expect(s.stage).toBe("followup");
    expect(directives).toEqual(["tell", "ask_if_helped"]);
  });
  it("propose le dépannage quand la ligne ne marche pas", () => {
    const { directives } = conclusion([text("Je veux vérifier l'identification de ma SIM"), { type: "option", value: "agency" }, { type: "option", value: "yes" }, { type: "option", value: "no" }, { type: "option", value: "yes" }]);
    expect(directives).toEqual(["tell", "ask_if_helped"]);
  });
  it("règle à distance une tentative d'arnaque sans dommage, et envoie en urgence sinon", () => {
    const call = text("quelqu'un m'appelle et dit qu'il est d'airtel il demande mon code");
    expect(conclusion([call, { type: "option", value: "no" }]).s.stage).toBe("followup");
    const harmed = conclusion([call, { type: "option", value: "yes" }, { type: "option", value: "today" }]);
    expect(harmed.s.stage).toBe("locate");
  });
  it("comprend une SIM perdue ou volée, et un envoi au mauvais numéro", () => {
    expect(conclusion([text("on m'a volé mon téléphone")]).s).toMatchObject({ domain: "sim_lost", slots: { lost_issue: "stolen" } });
    expect(conclusion([text("j'ai envoyé 10000 francs au mauvais numéro")]).s).toMatchObject({ domain: "airtel_money", slots: { money_issue: "wrong_number" } });
  });
  it("répond directement aux questions courantes", () => {
    expect(conclusion([text("quels papiers je dois apporter")]).directives).toEqual(["document", "ask_if_helped"]);
    expect(conclusion([text("c'est combien le forfait 1 giga")]).directives).toEqual(["document", "ask_if_helped"]);
    expect(conclusion([text("mon téléphone accepte pas esim")]).s.stage).toBe("followup");
  });
  it("comprend l'écriture rapide des messages", () => {
    expect(conclusion([text("bjr g acheté 1 puce dans la rue c a quel nom svp")]).s.slots).toEqual({ acquisition: "street" });
  });
});

describe("autres parcours", () => {
  it("« au marché » n'est pas pris pour « ça marche »", () => {
    expect(play([text("La puce achetée au marché est à quel nom, je veux vérifier mon enregistrement")]).s.slots).toEqual({ acquisition: "street" });
  });
  it("guide pas à pas et ne retient que les étapes réellement faites", () => {
    const { s } = play([text("Internet ne marche plus")]);
    expect(s.stage).toBe("guide");
    expect(s.guideOrder).toEqual([1, 0, 2, 3]);
    const next = play([text("toujours pareil"), text("je ne peux pas")], s);
    expect(next.s.steps).toEqual([{ index: 1, result: "unresolved" }, { index: 0, result: "skipped" }]);
  });
  it("demande une précision plutôt que de deviner", () => expect(play([text("j'ai un souci")]).directives).toEqual(["clarify"]));
  it("un bouton périmé ne fait pas sauter d'étape", () => {
    expect(play([{ type: "option", value: "yes" }]).s.stage).toBe("open");
    expect(play([{ type: "action", action: "step_solved" }]).directives).toEqual(["clarify"]);
  });
  it("chaque question a des réponses distinctes dans toutes les langues", () => {
    for (const d of Object.values(DOMAINS)) for (const q of d.questions) for (const l of ["fr", "ha"] as const) {
      expect(new Set(q.options.map((o) => o.label[l])).size).toBe(q.options.length);
    }
  });
});

describe("états du dossier", () => {
  const me = { userId: "a", role: "agent" } as const;
  it("exige l'arrivée du client avant le traitement", () => {
    expect(blockedReason("start", { status: "accepted", arrivedAt: null, assignedTo: "a" }, me)).toMatch(/arrivée/);
    expect(blockedReason("start", { status: "accepted", arrivedAt: new Date(), assignedTo: "a" }, me)).toBeNull();
  });
  it("protège le dossier d'un collègue, sauf pour le superviseur", () => {
    const c = { status: "in_progress", arrivedAt: new Date(), assignedTo: "b" } as const;
    expect(blockedReason("close", c, me)).toMatch(/collègue/);
    expect(blockedReason("close", c, { ...me, role: "supervisor" })).toBeNull();
  });
  it("interdit de déclarer résolu un dossier jamais traité", () => {
    expect(closableOutcomes("accepted", true)).toEqual(["no_show"]);
    expect(closableOutcomes("in_progress", true)).not.toContain("no_show");
  });
});
