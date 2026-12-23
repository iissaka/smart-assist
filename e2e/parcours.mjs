/**
 * Parcours de démonstration complet, joué dans un vrai navigateur contre un serveur de production
 * démarré sur une base vide et jetable. Prérequis : npm run build, et Chrome ou Edge installé.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";

const PORT = process.env.E2E_PORT ?? "3199";
const BASE = `http://localhost:${PORT}`;
const CHAT = `${BASE}/c/airtel`;
const DATA = ".data/e2e-pg";
const SHOTS = "e2e/captures";
rmSync(DATA, { recursive: true, force: true });
mkdirSync(SHOTS, { recursive: true });

const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const server = spawn(process.execPath, [next, "start", "-p", PORT], {
  env: { ...process.env, DEMO_MODE: "true", DATABASE_URL: "", PGLITE_DIR: DATA, AI_MODEL_URL: "", APP_URL: "" },
  stdio: ["ignore", "pipe", "pipe"],
});
let log = "";
server.stdout.on("data", (d) => (log += d));
server.stderr.on("data", (d) => (log += d));

const BLANK = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
const problems = [];
let n = 0;
const step = async (name, fn) => {
  await fn();
  console.log(`  ok ${String(++n).padStart(2)}  ${name}`);
};

async function launch() {
  for (const channel of ["chrome", "msedge"]) {
    try { return await chromium.launch({ channel }); } catch { /* navigateur suivant */ }
  }
  throw new Error("Ni Chrome ni Edge n'a pu être démarré.");
}

let browser;
try {
  for (let i = 0; ; i++) {
    if (await fetch(`${BASE}/connexion`).then((r) => r.ok, () => false)) break;
    assert(i < 80, `Le serveur n'a pas démarré.\n${log}`);
    await new Promise((r) => setTimeout(r, 500));
  }
  browser = await launch();
  const open = async (options = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 }, locale: "fr-FR", reducedMotion: "reduce", ...options });
    ctx.setDefaultTimeout(15_000);
    await ctx.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ contentType: "image/png", body: BLANK })); // ne pas solliciter OpenStreetMap à chaque test
    const page = await ctx.newPage();
    page.on("pageerror", (e) => problems.push(`erreur de page : ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error" && !/status of (401|403|404|409|422|429)/.test(m.text())) problems.push(`console : ${m.text()}`); });
    return page;
  };
  const shot = (page, name, fullPage = true) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage });
  const noOverflow = async (page, name) => assert(await page.evaluate(() => document.documentElement.scrollWidth) <= page.viewportSize().width + 1, `Débordement horizontal : ${name}`);

  const client = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, geolocation: { latitude: 13.5208, longitude: 2.1003, accuracy: 25 } });
  const say = async (text) => { await client.getByLabel("Votre message").fill(text); await client.getByRole("button", { name: "Envoyer" }).click(); };
  const tap = (name) => client.getByRole("button", { name, exact: true }).click();
  const log_ = client.getByRole("log");

  console.log("Client, sur mobile");
  await step("ouvre le conseiller", async () => { await client.goto(CHAT); await client.getByRole("heading", { name: /Comment puis-je vous aider/ }).waitFor(); await noOverflow(client, "accueil mobile"); await shot(client, "01-accueil-mobile"); });
  await step("un code PIN envoyé par erreur est masqué", async () => {
    await say("mon code PIN est 4821");
    await log_.getByText(/PIN/).last().waitFor();
    await client.waitForFunction(() => !document.querySelector("[role=log]")?.textContent?.includes("4821"));
  });
  await step("explique son problème", async () => { await say("J'ai acheté ma SIM à un vendeur ambulant, j'ai peur qu'elle soit à son nom"); await log_.getByText(/pièce d'identité \?/).waitFor(); });
  await step("le conseiller ne redemande pas où la carte a été achetée", async () => assert.equal(await log_.getByText("Où avez-vous obtenu cette carte SIM ?").count(), 0));
  await step("répond aux trois questions", async () => {
    await tap("Non");
    await log_.getByText(/La ligne fonctionne-t-elle/).waitFor(); await tap("Oui");
    await log_.getByText(/en cours de validité/).waitFor(); await tap("Oui");
    await log_.getByText(/Seul un agent habilité/).first().waitFor();
    await shot(client, "02-conseil-mobile");
  });
  await step("le conseiller tire une conclusion des réponses, puis demande la localisation", async () => {
    await log_.getByText(/Personne ne vous a demandé de pièce d'identité/).waitFor();
    await log_.getByText(/Activez votre localisation, ou écrivez votre quartier/).waitFor();
    assert.equal(await client.getByRole("link", { name: /point de service|dossier|agence/i }).count(), 0);
    await shot(client, "02-conclusion-mobile", false);
  });
  await step("le client active sa localisation, le conseiller le situe et propose les points proches", async () => {
    await client.context().grantPermissions(["geolocation"]);
    await client.getByRole("button", { name: "Activer ma localisation" }).click();
    await log_.getByText(/Je vous situe près de Plateau/).waitFor();
    const list = client.getByTestId("points").last();
    assert.equal(await list.getByTestId("point").count(), 3);
    assert.match(await list.getByTestId("point").first().innerText(), /Agence Démo Plateau[\s\S]*Proche[\s\S]*km/);
    await noOverflow(client, "points mobile");
    await list.evaluate((i) => i.scrollIntoView({ block: "start" }));
    await shot(client, "03-points-mobile", false);
    await client.getByRole("button", { name: "Choisir ce point : Agence Démo Plateau" }).click();
  });
  let reference, qr;
  await step("aucun formulaire d'accord ni mention de prototype", async () => {
    await client.getByTestId("reference").waitFor();
    assert.doesNotMatch(await client.locator("body").innerText(), /prototype|non affilié|J'accepte|Votre accord/i);
  });
  await step("reçoit une référence et un QR code", async () => {
    reference = (await client.getByTestId("reference").innerText()).trim();
    assert.match(reference, /^ASA-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    const image = client.getByAltText("QR code de votre demande");
    await client.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth));
    await image.evaluate((i) => i.scrollIntoView({ block: "center" }));
    qr = await image.screenshot();
    await noOverflow(client, "ticket mobile");
    await shot(client, "05-ticket-mobile");
  });

  const login = async (page, name) => { await page.goto(`${BASE}/connexion`); await page.getByRole("button", { name: new RegExp(`Entrer en tant que ${name}`) }).click(); await page.waitForURL(/\/(agent|plateforme)$/); };

  console.log("Agent d'un autre point");
  const other = await open();
  await step("ne trouve pas le dossier", async () => {
    await login(other, "Agent Grand Marché");
    await other.getByLabel("Référence du dossier").fill(reference);
    await other.getByRole("button", { name: "Ouvrir" }).click();
    await other.getByRole("alert").first().waitFor();
    assert.match(other.url(), /\/agent$/);
  });

  console.log("Agent du Plateau");
  const agent = await open();
  let before;
  await step("ouvre le dashboard", async () => {
    await login(agent, "Agent Plateau 1");
    before = Number(await agent.getByTestId("kpi-closed").innerText());
    await agent.getByText(reference).first().waitFor();
    await noOverflow(agent, "dashboard"); await shot(agent, "06-dashboard");
  });
  await step("ouvre le dossier en lisant l'image du QR code", async () => {
    await agent.getByLabel("Image du QR code").setInputFiles({ name: "qr.png", mimeType: "image/png", buffer: qr });
    await agent.getByRole("heading", { name: reference }).waitFor();
  });
  await step("lit un résumé structuré, sans l'historique non partagé", async () => {
    for (const t of ["Déclaré par le client", "Expliqué par le conseiller IA", "Reste à vérifier", "Réservé à un agent habilité"]) await agent.getByRole("heading", { name: t }).waitFor();
    await shot(agent, "07-dossier");
    await agent.getByRole("tab", { name: "Conversation" }).click();
    await agent.getByText("La conversation reste privée : seul le résumé est transmis.").waitFor();
    assert.doesNotMatch(await agent.content(), /4821|code masqué/);
    await agent.getByRole("tab", { name: "Historique" }).click();
    await agent.getByText("Dossier transmis par le client").waitFor();
    await agent.getByRole("tab", { name: "Résumé" }).click();
  });
  await step("accepte, enregistre l'arrivée, commence", async () => {
    for (const b of ["Accepter la prise en charge", "Enregistrer l'arrivée du client", "Commencer le traitement"]) await agent.getByRole("button", { name: b }).first().click();
    await agent.getByText("Cochez au fur et à mesure.").waitFor();
  });
  await step("met en attente d'un complément, puis reprend", async () => {
    await agent.getByRole("button", { name: "Demander un complément" }).click();
    await agent.getByLabel("Information à demander au client").fill("Avez-vous encore le support de la carte SIM ?");
    await agent.getByRole("button", { name: "Mettre en attente" }).click();
    await agent.getByRole("button", { name: "Reprendre le dossier" }).click();
    await agent.getByText("Cochez au fur et à mesure.").waitFor();
  });
  await step("coche les vérifications et ajoute une note interne", async () => {
    const boxes = agent.getByRole("checkbox");
    for (let i = 0; i < await boxes.count(); i++) { await boxes.nth(i).click(); await agent.waitForFunction((k) => { const b = document.querySelectorAll("input[type=checkbox]")[k]; return b.checked && !b.disabled; }, i); }
    await agent.getByLabel("Nouvelle note").fill("Vérification simulée, client informé.");
    await agent.getByRole("button", { name: "Ajouter la note" }).click();
    await agent.getByRole("listitem").filter({ hasText: "Vérification simulée" }).waitFor();
  });
  await step("clôture avec un résultat et un motif", async () => {
    await agent.getByRole("button", { name: "Clôturer le dossier" }).click();
    await agent.getByLabel("Résultat", { exact: true }).selectOption({ label: "Résolu" });
    await agent.getByLabel("Motif de clôture").fill("Identification régularisée (simulation).");
    await agent.getByLabel("Minutes passées à redemander des informations").fill("1");
    await shot(agent, "09-cloture");
    await agent.getByRole("button", { name: "Clôturer", exact: true }).click();
    await agent.getByRole("heading", { name: "Clôture" }).waitFor();
    await shot(agent, "10-dossier-clos");
  });
  await step("le dashboard compte un dossier clôturé de plus", async () => {
    await agent.goto(`${BASE}/agent`);
    assert.equal(Number(await agent.getByTestId("kpi-closed").innerText()), before + 1);
  });
  await step("filtre la liste des dossiers", async () => {
    await agent.goto(`${BASE}/agent/dossiers?q=${reference}`);
    assert.equal(await agent.getByTestId("case-row").count(), 1);
    await agent.goto(`${BASE}/agent/dossiers`); await noOverflow(agent, "dossiers"); await shot(agent, "11-dossiers", false);
  });
  await step("les essais sont séparés du jeu fictif dans les indicateurs", async () => {
    await agent.goto(`${BASE}/indicateurs?source=demo_live`); await agent.getByText("Données fictives.").waitFor();
    await shot(agent, "12-indicateurs-essais");
    await agent.goto(`${BASE}/indicateurs`); await noOverflow(agent, "indicateurs"); await shot(agent, "13-indicateurs");
  });
  await step("n'a pas accès à l'administration", async () => { await agent.goto(`${BASE}/admin`); assert.doesNotMatch(agent.url(), /\/admin$/); });

  console.log("Client, après la visite");
  await step("n'a aucun accès au dossier", async () => {
    const r1 = await client.request.get(`${BASE}/dossier`); assert.equal(r1.status(), 404);
    await client.goto(`${BASE}/agent/dossiers`); assert.match(client.url(), /\/connexion/);
    await client.goto(CHAT);
  });
  await step("donne son avis", async () => {
    await client.getByRole("button", { name: /^5 / }).click();
    await client.getByText("Merci pour votre avis.").waitFor();
    await shot(client, "08-apres-visite-mobile");
  });

  console.log("Administration");
  const admin = await open();
  await step("voit les dossiers de toutes les agences, en lecture seule", async () => {
    await login(admin, "Administration"); await noOverflow(admin, "plateforme"); await shot(admin, "14-admin");
    await admin.goto(`${BASE}/agent/dossiers?q=${reference}`);
    await admin.getByTestId("case-row").getByRole("link").first().click();
    await admin.getByRole("heading", { name: reference }).waitFor();
    assert.equal(await admin.getByRole("button", { name: /Accepter|Commencer|Clôturer|Ajouter la note/ }).count(), 0);
    await shot(admin, "30-admin-dossier");
  });
  await step("le client supprime toutes ses données", async () => {
    await client.locator("summary").filter({ hasText: "Vos données" }).click();
    await client.getByRole("button", { name: "Tout supprimer" }).click();
    await client.getByRole("button", { name: /^Confirmer/ }).click();
    await client.getByRole("heading", { name: /Comment puis-je vous aider/ }).waitFor();
    await admin.goto(`${BASE}/agent/dossiers?q=${reference}`);
    assert.equal(await admin.getByTestId("case-row").count(), 0);
  });
  await step("gère les points de service", async () => {
    await admin.goto(`${BASE}/admin/points`); await shot(admin, "15-admin-points");
    await admin.getByRole("link", { name: "Agence Démo Plateau" }).click();
    await admin.getByLabel("Téléphone").fill("Numéro fictif"); await shot(admin, "16-admin-point");
    await admin.getByRole("button", { name: "Enregistrer le point de service" }).click();
    await admin.waitForURL(/\/admin\/points$/);
  });
  await step("le document piégé ne peut pas être validé", async () => {
    await admin.goto(`${BASE}/admin/documents`);
    const trapped = admin.getByTestId("document").filter({ hasText: "Validation bloquée" }).first();
    assert.equal(await trapped.getByRole("button", { name: "Valider" }).isDisabled(), true);
    await shot(admin, "17-admin-documents");
  });
  await step("le journal enregistre l'accès refusé", async () => { await admin.goto(`${BASE}/admin/journal`); await admin.getByText("Dossier d'un autre point de service").first().waitFor(); await shot(admin, "18-journal", false); });

  console.log("Haoussa, ordinateur et tablette");
  const desk = await open();
  await step("conversation en haoussa", async () => {
    await desk.goto(CHAT); await desk.getByRole("heading", { name: /Comment puis-je vous aider/ }).waitFor(); await noOverflow(desk, "accueil"); await shot(desk, "29-accueil-ordinateur");
    await desk.getByRole("button", { name: "Hausa" }).click();
    await desk.getByRole("heading", { name: /Ta yaya zan taimaka muku/ }).waitFor();
    await desk.getByLabel("Saƙonku").fill("Na sayi katin SIM a titi, ina tsoron ba a sunana yake ba");
    await desk.getByRole("button", { name: "Aika" }).click();
    await desk.getByText(/katin shaidarku\?/).waitFor(); await shot(desk, "19-haoussa");
    await desk.getByRole("button", { name: "Français" }).click();
  });
  await step("autres pages sur ordinateur et tablette", async () => {
    for (const [i, path] of ["demo", "confidentialite", "connexion", "idee"].entries()) { await desk.goto(`${BASE}/${path}`); await noOverflow(desk, path); await shot(desk, `2${i}-${path}`); }
    const tablet = await open({ viewport: { width: 820, height: 1180 } });
    await login(tablet, "Agent Plateau 1"); await noOverflow(tablet, "dashboard tablette"); await shot(tablet, "25-dashboard-tablette");
    const phone = await open({ viewport: { width: 390, height: 844 } });
    await login(phone, "Superviseur"); await noOverflow(phone, "dashboard mobile"); await shot(phone, "26-dashboard-mobile");
    await phone.goto(`${BASE}/indicateurs`); await noOverflow(phone, "indicateurs mobile"); await shot(phone, "27-indicateurs-mobile");
  });
  await step("l'administration remet la démonstration à zéro", async () => {
    await admin.goto(`${BASE}/admin`);
    await admin.getByRole("button", { name: "Réinitialiser la démonstration" }).click();
    await admin.getByRole("button", { name: "Confirmer la réinitialisation" }).click();
    await admin.waitForURL(/\/connexion$/);
    await login(admin, "Agent Plateau 1");
    assert.equal(Number(await admin.getByTestId("kpi-closed").innerText()), before);
  });
  assert.deepEqual([...new Set(problems)], [], "Erreurs relevées dans le navigateur");
  console.log(`\n${n} étapes réussies. Captures : ${SHOTS}`);
} catch (e) {
  console.error(`\nÉCHEC après ${n} étapes :`, e.message);
  for (const [i, p] of (browser?.contexts().flatMap((c) => c.pages()) ?? []).entries()) { console.error(p.url()); await p.screenshot({ path: `${SHOTS}/echec-${i}.png` }).catch(() => {}); }
  if (problems.length) console.error([...new Set(problems)].join("\n"));
  console.error(log.split("\n").filter((l) => !/Application Control|swc-win32/.test(l)).slice(-25).join("\n"));
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill();
}
