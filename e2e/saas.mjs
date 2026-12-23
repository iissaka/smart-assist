/**
 * La plateforme de A à Z, sur une base vide et jetable : une entreprise demande son chat, l'administration générale l'installe
 * (vrai PDF, tableau, logo), les clients obtiennent leurs réponses. Prérequis : npm run build.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";

const PORT = process.env.E2E_PORT ?? "3197", BASE = `http://localhost:${PORT}`, DATA = ".data/e2e-saas", SHOTS = "e2e/captures";
rmSync(DATA, { recursive: true, force: true });
rmSync(`${DATA}-acces.txt`, { force: true });
mkdirSync(SHOTS, { recursive: true });
const server = spawn(process.execPath, [createRequire(import.meta.url).resolve("next/dist/bin/next"), "start", "-p", PORT], {
  env: { ...process.env, DEMO_MODE: "", DATABASE_URL: "", PGLITE_DIR: DATA, AI_MODEL_URL: "", APP_URL: "", ADMIN_EMAIL: "", ADMIN_PASSWORD: "" }, stdio: ["ignore", "pipe", "pipe"],
});
let log = "", n = 0, browser;
server.stdout.on("data", (d) => (log += d));
server.stderr.on("data", (d) => (log += d));
const problems = [];
const step = async (name, fn) => { await fn(); console.log(`  ok ${String(++n).padStart(2)}  ${name}`); };

const GUIDE = `<html lang="fr"><body style="font-family:Arial"><h1>Clinique du Fleuve, guide des patients</h1>
<h2>Horaires de consultation</h2><p>Les consultations ont lieu du lundi au vendredi, de 8h à 17h. Le samedi, la clinique reçoit de 9h à 12h. Elle est fermée le dimanche, sauf les urgences.</p>
<h2>Prendre rendez-vous</h2><p>Le rendez-vous se prend à l'accueil ou par WhatsApp, au moins un jour à l'avance. Apportez votre carnet de santé et vos derniers résultats.</p>
<h2>Moyens de paiement</h2><p>La clinique accepte les espèces, la carte bancaire et le paiement mobile. Le paiement se fait avant la consultation.</p></body></html>`;
const PRICES = "Service;Prix\nConsultation générale;10 000 F\nConsultation de pédiatrie;15 000 F\nÉchographie;20 000 F\n";

try {
  for (let i = 0; !(await fetch(BASE).then((r) => r.ok, () => false)); i++) { assert(i < 80, "Le serveur n'a pas démarré."); await new Promise((r) => setTimeout(r, 500)); }
  browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch({ channel: "msedge" }));
  const open = async (options = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 }, locale: "fr-FR", reducedMotion: "reduce", ...options });
    ctx.setDefaultTimeout(15_000);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/status of (400|401|403|404|409|422)/.test(m.text())) problems.push(m.text()); });
    return page;
  };
  const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
  const shot = async (page, name, fullPage = false) => {
    assert(await page.evaluate(() => document.documentElement.scrollWidth) <= page.viewportSize().width + 1, `Débordement horizontal : ${name}`);
    await page.screenshot({ path: `${SHOTS}/saas-${name}.png`, fullPage });
  };
  // Le fichier des accès s'écrit à la première ouverture de la base : il se lit au moment voulu.
  const passwordOf = (mail) => readFileSync(`${DATA}-acces.txt`, "utf8").match(new RegExp(`${mail}\\s+Mot de passe\\s+: (\\S+)`))[1];
  const login = async (page, mail, password, home) => {
    await page.goto(`${BASE}/connexion`); await page.getByLabel("Adresse e-mail").fill(mail); await page.getByLabel("Mot de passe").fill(password);
    await page.getByRole("button", { name: "Se connecter" }).click(); await page.waitForURL(home);
  };
  const view = (page, name) => page.getByRole("navigation", { name: /^Administration|Réglage/ }).first().getByRole("button", { name }).click();
  const ask = async (page, text) => {
    await page.getByLabel("Votre message").fill(text); await page.getByRole("button", { name: "Envoyer" }).click();
    await page.getByRole("log").getByText(text).last().waitFor();
    await page.waitForFunction(() => document.querySelector("[role=log]")?.getAttribute("aria-busy") === "false");
    return (await page.getByRole("log").locator("li").filter({ has: page.getByRole("button", { name: "Copier la réponse" }) }).last().innerText()).trim();
  };

  const maker = await open();
  await maker.setContent(GUIDE);
  const pdf = await maker.pdf({ format: "A4" });
  await maker.setContent(`<div id="logo" style="width:200px;height:200px;border-radius:50px;background:#0f766e;display:grid;place-items:center;color:white;font:700 120px Arial">C</div>`);
  const logo = await maker.locator("#logo").screenshot({ omitBackground: true });

  await step("la page d'accueil présente le service, sans inscription libre", async () => {
    const page = await open(); await page.goto(BASE); await page.getByRole("heading", { level: 1 }).waitFor();
    assert.doesNotMatch(await page.locator("body").innerText(), /airtel|prototype/i);
    await shot(page, "01-accueil", true);
    assert.equal((await page.request.get(`${BASE}/creer`)).status(), 404);
    assert.equal((await page.request.post(`${BASE}/api/entreprise/inscription`, { data: {} })).status(), 404);
    const small = await open(phone); await small.goto(BASE); await shot(small, "02-accueil-mobile", true); await small.context().close();
  });
  await step("une entreprise demande son chat", async () => {
    const page = await open(phone); await page.goto(BASE); await page.getByRole("link", { name: "Demander mon chat" }).click();
    await page.getByLabel("Nom de l'entreprise").fill("Clinique du Fleuve"); await page.getByLabel("Votre nom").fill("Dr Moussa");
    await page.getByLabel("Téléphone ou e-mail").fill("90 11 22 33"); await page.getByLabel(/Votre activité/).fill("Clinique à Niamey.");
    await shot(page, "03-demande-mobile"); await page.getByRole("button", { name: "Demander mon chat" }).click();
    await page.getByText("Merci, votre demande est envoyée.").waitFor();
  });
  const admin = await open();
  await step("l'administration générale voit les entreprises et la demande", async () => {
    await login(admin, "admin@smartassist.local", passwordOf("admin@smartassist.local"), /\/plateforme$/);
    await admin.getByTestId("company").filter({ hasText: "Airtel" }).waitFor();
    await shot(admin, "04-plateforme", true);
    await view(admin, /Demandes/); await admin.getByTestId("request").filter({ hasText: "90 11 22 33" }).waitFor(); await shot(admin, "05-demandes", true);
  });
  let slug;
  await step("elle crée le chat depuis la demande", async () => {
    await admin.getByRole("button", { name: "Créer ce chat" }).click();
    assert.equal(await admin.getByLabel("Nom de l'entreprise").inputValue(), "Clinique du Fleuve");
    await admin.getByLabel(/Contact donné aux clients/).fill("Accueil, 00 00 00 00");
    await shot(admin, "06-nouvelle"); await admin.getByRole("button", { name: "Créer le chat" }).click();
    await admin.waitForURL(/\/plateforme\/clinique-du-fleuve\?vue=fichiers$/); slug = "clinique-du-fleuve";
    await admin.getByRole("heading", { name: "Déposez les documents de l'entreprise" }).waitFor();
  });
  await step("elle dépose un PDF et un tableau : le chat est en ligne", async () => {
    await admin.getByLabel("Choisir un fichier").setInputFiles([{ name: "guide-patients.pdf", mimeType: "application/pdf", buffer: pdf }, { name: "tarifs.csv", mimeType: "text/csv", buffer: Buffer.from(PRICES) }]);
    await admin.getByText(/C'est en ligne/).waitFor({ timeout: 30_000 });
    await admin.getByTestId("file").nth(1).waitFor(); assert.equal(await admin.getByTestId("file").count(), 2); await shot(admin, "07-fichiers", true);
  });
  await step("le logo donne sa couleur au chat", async () => {
    await view(admin, "Apparence"); await admin.getByLabel("Ajouter le logo").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: logo });
    await admin.getByText(/a pris sa couleur/).waitFor();
    assert.equal(await admin.getByRole("radio", { name: "Couleur #0f766e" }).isChecked(), true);
    assert.equal(await admin.getByLabel("Contact").inputValue(), "Accueil, 00 00 00 00");
    await admin.frameLocator("iframe").getByRole("heading", { name: "Comment puis-je vous aider ?" }).waitFor();
    await admin.waitForTimeout(800); await shot(admin, "08-apparence", true);
    await view(admin, "Partager"); assert.equal(await admin.getByTestId("link").inputValue(), `${BASE}/c/${slug}`); await shot(admin, "09-partager", true);
  });
  const visitor = await open(phone);
  await step("un client ouvre le lien et obtient les réponses du PDF", async () => {
    await visitor.goto(`${BASE}/c/${slug}`); await visitor.getByRole("heading", { name: "Comment puis-je vous aider ?" }).waitFor();
    assert.doesNotMatch(await visitor.locator("body").innerText(), /airtel|hausa|position|administration/i);
    await shot(visitor, "10-chat-mobile");
    assert.match(await ask(visitor, "Vous êtes ouverts le samedi ?"), /9h à 12h/);
    assert.match(await ask(visitor, "Et le dimanche ?"), /fermée le dimanche/i);
    assert.match(await ask(visitor, "je peux payer avec ma carte bancaire ?"), /carte bancaire/);
    await shot(visitor, "11-reponse-mobile");
    assert(await visitor.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), "La page entière défile derrière le chat");
    const all = await ask(visitor, "Quels sont vos tarifs ?"); assert.match(all, /10 000 F[\s\S]*15 000 F[\s\S]*20 000 F/);
  });
  const MISSING = "Avez-vous une ambulance ?";
  await step("sans réponse, le chat le dit ; l'administration répond une fois, le chat s'en souvient", async () => {
    const r = await ask(visitor, MISSING); assert.match(r, /pas trouvé/); assert.match(r, /00 00 00 00/);
    await admin.goto(`${BASE}/plateforme/${slug}`); await admin.getByText(MISSING).waitFor(); await admin.waitForTimeout(1000); await shot(admin, "12-vue-ensemble", true);
    await view(admin, /Questions/); await admin.getByTestId("missing").waitFor(); await shot(admin, "13-questions", true);
    await admin.getByLabel(`Réponse à : ${MISSING}`).fill("Oui, une ambulance est disponible jour et nuit."); await admin.getByRole("button", { name: "Répondre" }).click();
    await admin.getByText("Réponse ajoutée au chat.").waitFor(); await admin.getByTestId("missing").waitFor({ state: "detached" });
    assert.match(await ask(visitor, "vous avez une ambulance ?"), /jour et nuit/);
  });
  await step("l'historique garde les conversations, le client peut les supprimer", async () => {
    const pc = await open(); await pc.goto(`${BASE}/c/${slug}`); await pc.getByRole("heading", { name: "Comment puis-je vous aider ?" }).waitFor(); await shot(pc, "14-chat-pc");
    await ask(pc, "Comment prendre rendez-vous ?"); await pc.getByRole("button", { name: "Nouvelle conversation" }).first().click();
    await pc.getByRole("heading", { name: "Comment puis-je vous aider ?" }).waitFor(); await ask(pc, "Quels sont vos horaires ?");
    const history = pc.getByRole("navigation", { name: "Conversations" }); await history.getByRole("listitem").nth(1).waitFor(); assert.equal(await history.getByRole("listitem").count(), 2);
    await history.getByRole("button", { name: "Supprimer la conversation : Comment prendre rendez-vous ?" }).click(); await history.getByRole("button", { name: "Supprimer ?" }).click();
    await pc.waitForFunction(() => document.querySelectorAll("nav[aria-label=Conversations] li").length === 1);
  });
  await step("la liste montre l'activité ; un chat suspendu ne répond plus", async () => {
    await admin.getByRole("link", { name: "Toutes les entreprises" }).first().click(); await admin.waitForURL(/\/plateforme$/);
    const row = admin.getByTestId("company").filter({ hasText: "Clinique du Fleuve" });
    assert.match(await row.innerText(), /En ligne/); await shot(admin, "15-liste", true);
    await row.getByRole("button", { name: "Suspendre Clinique du Fleuve" }).click(); await admin.getByText("Le chat de Clinique du Fleuve est suspendu.").waitFor();
    assert.equal((await admin.request.get(`${BASE}/c/${slug}`)).status(), 404);
    await row.getByRole("button", { name: "Réactiver Clinique du Fleuve" }).click(); await admin.getByText(/de nouveau en ligne/).waitFor();
    assert.equal((await admin.request.get(`${BASE}/c/${slug}`)).status(), 200);
  });
  await step("une autre entreprise ne voit rien de la première", async () => {
    await admin.getByRole("button", { name: "Nouvelle entreprise" }).click(); await admin.getByLabel("Nom de l'entreprise").fill("Clinique du Fleuve");
    await admin.getByRole("button", { name: "Créer le chat" }).click(); await admin.waitForURL(/\/plateforme\/clinique-du-fleuve-2\?vue=fichiers$/);
    const cross = await open(); await cross.goto(`${BASE}/c/clinique-du-fleuve-2`); assert.match(await ask(cross, "Quels sont vos tarifs ?"), /pas trouvé/);
  });
  await step("un guichet Airtel n'a pas accès à la plateforme", async () => {
    const desk = await open(); await login(desk, "katako@smartassist.local", passwordOf("katako@smartassist.local"), /\/agent$/);
    for (const p of ["plateforme", `plateforme/${slug}`, "mon-chat"]) { await desk.goto(`${BASE}/${p}`); assert.match(desk.url(), /\/agent$/, `Accès non prévu : ${p}`); }
    for (const [url, data] of [[`/api/entreprise?c=${slug}`, { type: "ignore", question: "x" }], ["/api/plateforme", { type: "active", slug, active: false }]]) assert.equal((await desk.request.post(`${BASE}${url}`, { data })).status(), 403);
    assert.equal((await visitor.request.post(`${BASE}/api/plateforme`, { data: { type: "create", name: "Pirate" } })).status(), 401);
  });
  await step("un fichier supprimé ne sert plus ; un format refusé est expliqué, aussi sur téléphone", async () => {
    await admin.goto(`${BASE}/plateforme/${slug}?vue=fichiers`);
    await admin.getByRole("button", { name: "Supprimer tarifs.csv" }).click(); await admin.getByRole("button", { name: "Supprimer", exact: true }).click(); await admin.getByText("« tarifs.csv » est supprimé.").waitFor();
    assert.doesNotMatch(await ask(visitor, "combien coûte une échographie"), /20 000/);
    const m = await open(phone); await login(m, "admin@smartassist.local", passwordOf("admin@smartassist.local"), /\/plateforme$/);
    await shot(m, "16-plateforme-mobile", true);
    await m.goto(`${BASE}/plateforme/${slug}`); await m.getByLabel("Choisir un fichier").setInputFiles({ name: "photo.exe", mimeType: "application/octet-stream", buffer: Buffer.from("MZ") });
    await m.getByRole("alert").filter({ hasText: /Format/ }).waitFor(); await shot(m, "17-reglage-mobile", true);
    await m.goto(`${BASE}/c/${slug}/donnees`); await shot(m, "18-donnees-mobile", true);
  });
  assert.deepEqual([...new Set(problems)], []);
  console.log(`\n${n} étapes réussies pour la plateforme.`);
} catch (e) {
  console.error(`\nÉCHEC après ${n} étapes :`, e.message);
  for (const [i, p] of (browser?.contexts().flatMap((c) => c.pages()) ?? []).entries()) await p.screenshot({ path: `${SHOTS}/saas-echec-${i}.png` }).catch(() => {});
  console.error([...new Set(problems)].join("\n"), log.split("\n").filter((l) => !/Application Control|swc-win32/.test(l)).slice(-15).join("\n"));
  process.exitCode = 1;
} finally { await browser?.close(); server.kill(); }
