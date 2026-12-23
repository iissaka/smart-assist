/** Mode réel, de A à Z, sur une base vide et jetable : client → point public → guichet → administration. Prérequis : npm run build. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";

const PORT = process.env.E2E_PORT ?? "3198", BASE = `http://localhost:${PORT}`, CHAT = `${BASE}/c/airtel`, DATA = ".data/e2e-reel", SHOTS = "e2e/captures";
const ACCESS = `${DATA}-acces.txt`;
rmSync(DATA, { recursive: true, force: true });
rmSync(ACCESS, { force: true });
mkdirSync(SHOTS, { recursive: true });
const server = spawn(process.execPath, [createRequire(import.meta.url).resolve("next/dist/bin/next"), "start", "-p", PORT], {
  env: { ...process.env, DEMO_MODE: "", DATABASE_URL: "", PGLITE_DIR: DATA, AI_MODEL_URL: "", APP_URL: "", ADMIN_EMAIL: "", ADMIN_PASSWORD: "" }, stdio: ["ignore", "pipe", "pipe"],
});
let log = "", n = 0, browser;
server.stdout.on("data", (d) => (log += d));
server.stderr.on("data", (d) => (log += d));
const problems = [];
const step = async (name, fn) => { await fn(); console.log(`  ok ${String(++n).padStart(2)}  ${name}`); };
const FORBIDDEN = /prototype|non affilié|fictif|fictive|démo\b|démonstration|simul/i;
try {
  for (let i = 0; !(await fetch(BASE).then((r) => r.ok, () => false)); i++) { assert(i < 80, "Le serveur n'a pas démarré."); await new Promise((r) => setTimeout(r, 500)); }
  browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch({ channel: "msedge" }));
  const open = async (options = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 }, locale: "fr-FR", reducedMotion: "reduce", ...options });
    ctx.setDefaultTimeout(15_000);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/status of (401|403|404|409)|openstreetmap/.test(m.text())) problems.push(m.text()); });
    return page;
  };
  const clean = async (page, name) => assert.doesNotMatch(await page.locator("body").innerText(), FORBIDDEN, `Mention interdite : ${name}`);
  const shot = (page, name, fullPage = false) => page.screenshot({ path: `${SHOTS}/reel-${name}.png`, fullPage });
  const client = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, geolocation: { latitude: 13.5208, longitude: 2.1003, accuracy: 20 }, permissions: ["geolocation"] });
  const chat = client.getByRole("log");
  const say = async (t) => { await client.getByLabel("Votre message").fill(t); await client.getByRole("button", { name: "Envoyer" }).click(); };
  const tap = (name) => client.getByRole("button", { name, exact: true }).click();
  await step("accueil sans mention de prototype", async () => { await client.goto(CHAT); await client.getByRole("heading", { name: /Comment puis-je vous aider/ }).waitFor(); await clean(client, "accueil"); });
  await step("la position réelle du client s'affiche en premier, avec le point le plus proche", async () => {
    await client.getByTestId("place").getByText("Plateau, Niamey").waitFor();
    assert.match(await client.getByTestId("nearest").innerText(), /Agence Airtel Katako[\s\S]*Proche[\s\S]*1,\d km/);
    await client.locator(".here-dot").waitFor(); await client.waitForTimeout(2500); await shot(client, "1-accueil"); await shot(client, "1-accueil-entier", true);
    await client.context().setGeolocation({ latitude: 13.5552, longitude: 2.1185, accuracy: 15 });
    await client.getByTestId("place").getByText("Lazaret, Niamey").waitFor(); // la personne s'est déplacée
    await client.context().setGeolocation({ latitude: 13.5208, longitude: 2.1003, accuracy: 15 });
    await client.getByTestId("place").getByText("Plateau, Niamey").waitFor();
  });
  await step("le conseiller analyse la SIM achetée dans la rue", async () => {
    await say("J'ai acheté ma SIM à un vendeur ambulant, j'ai peur qu'elle soit à son nom");
    await chat.getByText(/pièce d'identité \?/).waitFor(); await tap("Non");
    await chat.getByText(/La ligne fonctionne-t-elle/).waitFor(); await tap("Oui");
    await chat.getByText(/en cours de validité/).waitFor(); await tap("Oui");
  });
  let reference;
  await step("vrais points Airtel, vert si proche, rouge si loin", async () => {
    const auto = client.getByTestId("points");
    await auto.waitFor(); // position déjà connue : aucun bouton à toucher
    await chat.getByText(/Je vous situe près de Plateau/).waitFor();
    const rows = auto.getByTestId("point");
    assert.match(await rows.nth(0).innerText(), /Agence Airtel Katako[\s\S]*Proche/);
    assert.match(await rows.nth(1).innerText(), /siège[\s\S]*Loin/);
    const color = (i) => rows.nth(i).locator("span").first().evaluate((e) => getComputedStyle(e).backgroundColor);
    assert.equal(await color(0), "rgb(28, 107, 58)"); assert.equal(await color(1), "rgb(225, 5, 18)");
    await auto.evaluate((e) => e.scrollIntoView({ block: "start" }));
    await client.waitForTimeout(2500); // images de carte
    await shot(client, "2-points"); await clean(client, "points");
  });
  await step("choisir un point envoie la demande, sans formulaire", async () => {
    await client.getByRole("button", { name: "Choisir ce point : Agence Airtel Katako" }).click();
    reference = (await client.getByTestId("reference").innerText()).trim();
    await client.getByTestId("reference").evaluate((e) => e.scrollIntoView({ block: "center" }));
    await clean(client, "reçu"); await shot(client, "3-recu");
  });
  const access = readFileSync(ACCESS, "utf8");
  const passwordOf = (mail) => access.match(new RegExp(`${mail}\\s+Mot de passe\\s+: (\\S+)`))[1];
  const login = async (page, mail, password) => {
    await page.goto(`${BASE}/connexion`); await clean(page, "connexion");
    await page.getByLabel("Adresse e-mail").fill(mail); await page.getByLabel("Mot de passe").fill(password);
    await page.getByRole("button", { name: "Se connecter" }).click(); await page.waitForURL(/\/(agent|plateforme)$/);
  };
  const desk = await open();
  await step("le guichet de Katako traite et clôture le dossier", async () => {
    await login(desk, "katako@smartassist.local", passwordOf("katako@smartassist.local"));
    await clean(desk, "dashboard"); await shot(desk, "4-guichet");
    await desk.getByLabel("Référence du dossier").fill(reference); await desk.getByRole("button", { name: "Ouvrir" }).click();
    await desk.getByRole("heading", { name: reference }).waitFor(); await clean(desk, "dossier"); await shot(desk, "5-dossier", true);
    for (const b of ["Accepter la prise en charge", "Enregistrer l'arrivée du client", "Commencer le traitement"]) await desk.getByRole("button", { name: b }).first().click();
    await desk.getByText("Cochez au fur et à mesure.").waitFor();
    const boxes = desk.getByRole("checkbox");
    for (let i = 0; i < await boxes.count(); i++) { await boxes.nth(i).click(); await desk.waitForFunction((k) => { const b = document.querySelectorAll("input[type=checkbox]")[k]; return b.checked && !b.disabled; }, i); }
    await desk.getByRole("button", { name: "Clôturer le dossier" }).click();
    await desk.getByLabel("Résultat", { exact: true }).selectOption({ label: "Résolu" }); await desk.getByLabel("Motif de clôture").fill("Identification régularisée.");
    await desk.getByRole("button", { name: "Clôturer", exact: true }).click(); await desk.getByRole("heading", { name: "Clôture" }).waitFor();
  });
  const admin = await open();
  await step("l'administration voit des chiffres réels", async () => {
    await login(admin, "admin@smartassist.local", passwordOf("admin@smartassist.local"));
    assert.match(admin.url(), /plateforme$/); await clean(admin, "plateforme"); await shot(admin, "6-plateforme", true);
    await admin.getByRole("link", { name: "Visites et dossiers" }).click(); await admin.waitForURL(/\/agent$/);
    assert.equal((await admin.getByTestId("kpi-closed").innerText()).trim(), "1"); await clean(admin, "admin");
    for (const p of ["indicateurs", "admin/points", "admin/documents", "admin/ia", "admin/journal", "admin"]) { await admin.goto(`${BASE}/${p}`); await clean(admin, p); await shot(admin, `6-${p.replace("/", "-")}`, true); }
  });
  await step("l'administration crée un compte qui fonctionne", async () => {
    await admin.getByRole("button", { name: "Ajouter un utilisateur" }).click();
    await admin.getByLabel("Nom complet").fill("Agent Maradi"); await admin.getByLabel("Adresse e-mail").fill("maradi@exemple.test");
    await admin.getByLabel("Point de service").selectOption({ label: "Airtel Niger, Maradi" }); await admin.getByRole("button", { name: "Créer le compte" }).click();
    const password = (await admin.getByTestId("new-password").innerText()).trim(); await shot(admin, "7-compte", true);
    const other = await open(); await login(other, "maradi@exemple.test", password);
    await other.getByLabel("Référence du dossier").fill(reference); await other.getByRole("button", { name: "Ouvrir" }).click(); await other.getByRole("alert").first().waitFor();
  });
  await step("l'administration corrige l'IA et la réentraîne", async () => {
    await admin.goto(`${BASE}/admin/ia`);
    await admin.getByLabel("Ce que dirait un client").fill("mon truc de la famille a zappé"); await admin.getByRole("button", { name: "Analyser" }).click();
    await admin.getByTestId("guesses").waitFor();
    await admin.locator("#fix").selectOption("connectivity"); await admin.getByRole("button", { name: "Retenir ce sens" }).click();
    await admin.getByText("Phrase retenue.").waitFor();
    await admin.getByRole("button", { name: "Lancer l'entraînement" }).click();
    assert((await client.request.get(BASE)).ok()); // le conseiller répond pendant l'entraînement
    await admin.getByText(/Nouveau modèle en service/).waitFor({ timeout: 90_000 }); await shot(admin, "8-ia", true);
  });
  await step("sur ordinateur, position approximative signalée et corrigée sur la carte", async () => {
    const pc = await open({ geolocation: { latitude: 13.53, longitude: 2.11, accuracy: 3200 }, permissions: ["geolocation"] });
    await pc.goto(CHAT); await pc.getByText(/± 3,2 km/).waitFor(); await pc.waitForTimeout(2000);
    await pc.getByRole("button", { name: "Ce n'est pas ici ?" }).click();
    const box = pc.getByRole("dialog"); await box.locator(".leaflet-container").click({ position: { x: 200, y: 200 } });
    await box.getByText("Position indiquée par vous.").waitFor(); await pc.waitForTimeout(500);
    await pc.waitForFunction(() => { const t = [...document.querySelectorAll(".leaflet-tile")]; return t.length > 4 && t.every((x) => x.classList.contains("leaflet-tile-loaded")); }, null, { timeout: 30_000 }); await pc.waitForTimeout(400); await shot(pc, "9-pc-carte"); await box.getByRole("button", { name: "Fermer" }).click(); await pc.waitForTimeout(300); await shot(pc, "9-pc");
  });
  await step("pages publiques sans mention de prototype", async () => { for (const p of ["confidentialite", "idee"]) { await client.goto(`${BASE}/${p}`); await clean(client, p); } assert.equal((await client.request.get(`${BASE}/demo`)).status(), 404); });
  assert.deepEqual([...new Set(problems)], []);
  console.log(`\n${n} étapes réussies en mode réel.`);
} catch (e) {
  console.error(`\nÉCHEC après ${n} étapes :`, e.message);
  for (const [i, p] of (browser?.contexts().flatMap((c) => c.pages()) ?? []).entries()) await p.screenshot({ path: `${SHOTS}/reel-echec-${i}.png` }).catch(() => {});
  console.error([...new Set(problems)].join("\n"), log.split("\n").filter((l) => !/Application Control|swc-win32/.test(l)).slice(-15).join("\n"));
  process.exitCode = 1;
} finally { await browser?.close(); server.kill(); }
