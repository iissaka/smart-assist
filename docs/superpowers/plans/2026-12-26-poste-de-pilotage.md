# Administration générale : poste de pilotage — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Faire de `/plateforme` un poste de pilotage : tableau de bord, état de chaque entreprise, installation guidée, journal.

**Architecture:** Deux modules serveur nouveaux (`src/server/platform/overview.ts` pour l'état et le tableau de bord, `src/server/platform/journal.ts` pour le journal), lus par la page `/plateforme`. Les actions de réglage non tracées le deviennent par un petit traceur `asSystem` (les écritures du réglage tournent sous un rôle qui ne peut pas écrire dans `audit_logs`). L'installation guidée est un mode `?installer=1` de la console d'entreprise existante.

**Tech Stack:** Next.js 16 (webpack), React 19, TypeScript strict, Bootstrap 5.3 (Sass, `.bs`), PGlite / PostgreSQL, Vitest, playwright-core.

**Spec:** `docs/superpowers/specs/2026-12-26-poste-de-pilotage-design.md`

## Global Constraints

- Tout en français ; console Bootstrap existante (`console.scss`, style Able Pro) ; mobile compris.
- Lectures après `platformOnly` / `requirePlatformPage` ; aucune nouvelle route publique.
- Aucun chiffre inventé : valeur absente → « — ». L'état n'est jamais dit par la couleur seule (icône + texte).
- Fuseau `Africa/Niamey` (`config.timezone`, `localDate`, `addDays`, `dayStart` de `src/server/time.ts`).
- Graphique : `ColumnChart` de `src/components/space/column-chart.tsx`.
- Aucune donnée personnelle de client dans le journal ; au plus un nom de fichier.
- Pas de commit pendant l'exécution (règle de l'utilisateur : commit seulement sur demande).

## Review Focus

1. Une entreprise sans aucune conversation ni abonnement (base neuve) : tableau de bord et état s'affichent sans erreur, zéros et « — ». → test Task 1.
2. Airtel (moteur `visits`, sans abonnement ni fichier) : toujours « En ordre » sauf suspension impossible. → test Task 1.
3. Journal filtré sur une entreprise qui n'existe pas : liste vide, pas d'erreur. → test Task 2.
4. Un compte non plateforme (agent, gérant) appelle `platformHome` ou `platformJournal` : refus « forbidden ». → test Tasks 1 et 2.
5. Une ligne d'audit dont `entity_id` n'est pas un uuid (ex. formule, demande) : le journal ne plante pas. → test Task 2.

---

### Task 1: État des entreprises et tableau de bord (serveur)

**Files:**
- Create: `src/server/platform/overview.ts`
- Test: `tests/pilotage.test.ts`

**Interfaces:**
- Consumes: `listCompanies(s)` → `CompanyRow[]`, `billingOverview(s, today)` → `{ revenueMonth, active, ending, expired, rows: BillingRow[] }`, `listRequests(s)`, `SubStatus`, `AIRTEL`, `platformOnly` (déjà utilisé par ces services).
- Produces:
  - `export type Tone = "ok" | "watch" | "blocked"`
  - `export interface Health { tone: Tone; reason: string }`
  - `export function healthOf(c: { active: boolean; engine: "standard" | "visits"; files: number; missed: number }, sub: { status: SubStatus; endsOn: string | null }, today: string): Health`
  - `export type CompanyLine = CompanyRow & { health: Health }`
  - `export function withHealth(companies: CompanyRow[], billing: BillingRow[], today: string): CompanyLine[]`
  - `export interface PlatformHome { revenueMonth: number; active: number; suspended: number; chats: number; renew: number; daily: { day: string; chats: number }[]; todo: { requests: number; renew: number; noFile: number; missed: number; leads: number }; top: CompanyLine[] }`
  - `export async function platformHome(s: Staff, today = localDate()): Promise<PlatformHome>`

- [ ] **Step 1: Write the failing tests** in `tests/pilotage.test.ts` (setup comme `tests/abonnements.test.ts` : `platform` = `authenticate("admin@demo.local", DEMO_PASSWORD)`, `agent` = `agent.plateau@demo.local`).

```ts
it("donne l'état d'une entreprise, première règle qui s'applique", () => {
  const t = "2026-12-26", std = { active: true, engine: "standard" as const, files: 2, missed: 0 };
  const sub = (status: SubStatus, endsOn: string | null = null) => ({ status, endsOn });
  expect(healthOf({ ...std, active: false }, sub("expired"), t)).toEqual({ tone: "blocked", reason: "Suspendu" });
  expect(healthOf(std, sub("expired", "2026-12-20"), t)).toEqual({ tone: "blocked", reason: "Abonnement expiré" });
  expect(healthOf({ ...std, files: 0 }, sub("active", "2027-02-01"), t)).toEqual({ tone: "watch", reason: "Aucun fichier" });
  expect(healthOf(std, sub("none"), t)).toEqual({ tone: "watch", reason: "Sans abonnement" });
  expect(healthOf(std, sub("ending", "2026-12-29"), t)).toEqual({ tone: "watch", reason: "Abonnement : fin dans 3 jours" });
  expect(healthOf(std, sub("ending", "2026-12-26"), t)).toEqual({ tone: "watch", reason: "Abonnement : fin aujourd'hui" });
  expect(healthOf({ ...std, missed: 5 }, sub("active", "2027-02-01"), t)).toEqual({ tone: "watch", reason: "5 questions sans réponse" });
  expect(healthOf({ ...std, missed: 4 }, sub("trial", "2027-01-05"), t)).toEqual({ tone: "ok", reason: "En ordre" });
  expect(healthOf({ active: true, engine: "visits", files: 0, missed: 0 }, sub("none"), t)).toEqual({ tone: "ok", reason: "En ordre" });
});

it("résume toutes les entreprises pour l'administration générale seulement", async () => {
  // une entreprise neuve sans fichier, une avec un fichier et une conversation d'un client
  const empty = await createCompany(platform, { name: "Pilotage Vide" });
  const busy = await createCompany(platform, { name: "Pilotage Actif" });
  await addFile(await managerFor(platform, busy.slug), "faq.csv", new TextEncoder().encode("Question;Réponse\nHoraires ?;De 8h à 18h\n"));
  const key = `pilotage-${Math.random()}`, conv = await startConversation(key, "fr", busy);
  await handleTurn(key, conv.id, { type: "text", text: "Quels sont vos horaires ?" });
  const home = await platformHome(platform);
  expect(home.daily).toHaveLength(30);
  expect(home.daily.reduce((n, d) => n + d.chats, 0)).toBe(home.chats);
  expect(home.chats).toBeGreaterThanOrEqual(1);
  expect(home.todo.noFile).toBeGreaterThanOrEqual(1);
  expect(home.top.length).toBeLessThanOrEqual(5);
  expect(home.top.find((c) => c.slug === busy.slug)?.health.tone).toBeDefined();
  expect(withHealth(await listCompanies(platform), (await billingOverview(platform)).rows, localDate()).find((c) => c.slug === empty.slug)!.health.reason).toBe("Aucun fichier");
  await expect(platformHome(agent)).rejects.toMatchObject({ code: "forbidden" });
});
```

(Ajuster les imports et la forme exacte des appels `createCompany` / `startConversation` / `handleTurn` à ce que font `tests/espace.test.ts` et `tests/entreprises.test.ts`.)

- [ ] **Step 2: Run** `npx vitest run tests/pilotage.test.ts` — Expected: FAIL (module `@/server/platform/overview` introuvable).

- [ ] **Step 3: Implement `src/server/platform/overview.ts`.**
  - `healthOf` : règles dans cet ordre exact — `!active` → blocked « Suspendu » ; engine standard et `expired` → blocked « Abonnement expiré » ; standard et `files === 0` → watch « Aucun fichier » ; standard et `none` → watch « Sans abonnement » ; `ending` → watch « Abonnement : fin dans N jours » (N = jours entre `today` et `endsOn`, « fin aujourd'hui » si 0, « fin demain » si 1) ; `missed >= 5` → watch « N questions sans réponse » ; sinon ok « En ordre ». Airtel (`visits`) ne passe que par les règles « Suspendu » et « questions sans réponse ».
  - `withHealth` : associe chaque ligne à sa ligne `BillingRow` par `slug` (absente → `none`).
  - `platformHome` : `platformOnly(s)` ; réutilise `listCompanies`, `billingOverview`, `listRequests` ; une requête pour les conversations par jour sur 30 jours (toutes entreprises, `not is_test`, au moins un message client, jour dans `config.timezone`, même forme que `spaceHome`) ; une requête pour `leads` (`company_leads` en `status='new'`). `chats` = somme des `daily` ; `renew` = `ending + expired` ; `todo.missed` = somme des `missed` ; `todo.noFile` = entreprises standard sans fichier ; `top` = 5 premières par `chats` décroissant puis nom, avec leur état.

- [ ] **Step 4: Run** `npx vitest run tests/pilotage.test.ts` — Expected: PASS.

---

### Task 2: Journal de l'administration générale (serveur)

**Files:**
- Create: `src/server/platform/journal.ts`
- Modify: `src/server/companies/service.ts` (tracer `addFile`, `removeFile`, `updateLook`, `setLogo`, `teachAnswer`, `dismissQuestion`, `closeRequest`)
- Modify: `src/server/reports/service.ts` (tracer `generateNow`, `emailReport`, `markWhatsapp`)
- Modify: `src/lib/labels.ts` (libellés)
- Test: `tests/pilotage.test.ts`

**Interfaces:**
- Consumes: `audit(tx, {...})`, `asSystem`, `platformOnly`, `companyBySlug`.
- Produces:
  - `export const JOURNAL: Record<string, string>` dans `src/lib/labels.ts` (libellés ci-dessous).
  - `export interface JournalLine { id: number; at: Date; who: string; action: string; label: string; company: { slug: string; name: string } | null; detail: string | null }`
  - `export async function platformJournal(s: Staff, opts?: { slug?: string; limit?: number }): Promise<JournalLine[]>` (défaut `limit` 200).

Libellés (`JOURNAL`) : `company.create` « Chat créé », `company.suspend` « Chat suspendu », `company.resume` « Chat réactivé », `company.suspend.subscription` « Suspendu : abonnement expiré », `company.look` « Apparence changée », `company.logo` « Logo changé », `file.add` « Fichier ajouté », `file.remove` « Fichier retiré », `question.answer` « Réponse apprise », `question.dismiss` « Question écartée », `request.close` « Demande classée », `plan.save` « Formule enregistrée », `subscription.create` « Abonnement enregistré », `payment.create` « Paiement noté », `report.settings` « Envoi des rapports réglé », `report.create` « Rapport créé », `report.email` « Rapport envoyé par e-mail », `report.whatsapp` « Rapport envoyé par WhatsApp », `channel.telegram.save` « Telegram branché », `channel.telegram.remove` « Telegram retiré », `channel.whatsapp.save` « WhatsApp branché », `channel.whatsapp.remove` « WhatsApp retiré », `user.create` « Compte créé », `user.reset` « Nouveau mot de passe », `user.enable` « Compte réactivé », `user.disable` « Compte désactivé ». Action inconnue : le nom brut.

- [ ] **Step 1: Write the failing test**

```ts
it("trace les réglages et les montre dans le journal de l'administration générale", async () => {
  const a = await createCompany(platform, { name: "Journal Alpha" }), b = await createCompany(platform, { name: "Journal Beta" });
  const ma = await managerFor(platform, a.slug);
  await addFile(ma, "tarifs.csv", new TextEncoder().encode("Question;Réponse\nPrix ?;1000 F\n"));
  await setActive(platform, b.slug, false);
  const all = await platformJournal(platform);
  const file = all.find((l) => l.action === "file.add" && l.company?.slug === a.slug)!;
  expect(file).toMatchObject({ label: "Fichier ajouté", detail: "tarifs.csv", who: platform.fullName });
  expect(all.find((l) => l.action === "company.suspend")?.company?.slug).toBe(b.slug);
  expect(all[0]!.at.getTime()).toBeGreaterThanOrEqual(all.at(-1)!.at.getTime());
  const onlyA = await platformJournal(platform, { slug: a.slug });
  expect(onlyA.length).toBeGreaterThan(0);
  expect(onlyA.every((l) => l.company?.slug === a.slug)).toBe(true);
  expect(await platformJournal(platform, { slug: "n-existe-pas" })).toEqual([]);
  await expect(platformJournal(agent)).rejects.toMatchObject({ code: "forbidden" });
});

it("garde dans le journal les actions sans entreprise (formule) sans planter", async () => {
  const plans = await listPlans(platform);
  await savePlan(platform, { ...plans[0]! });
  const line = (await platformJournal(platform)).find((l) => l.action === "plan.save")!;
  expect(line).toMatchObject({ label: "Formule enregistrée", company: null });
});
```

- [ ] **Step 2: Run** `npx vitest run tests/pilotage.test.ts` — Expected: FAIL (module journal introuvable).

- [ ] **Step 3: Implement.**
  - Dans `companies/service.ts`, un traceur local `trace(s: Staff, action: string, metadata?: Record<string, unknown>)` qui écrit via `asSystem` une ligne `actorType "staff"`, `actorId s.id`, `entity "company"`, `entityId s.companyId` — appelé après chaque réglage réussi : `file.add` (`{ file: nom }`), `file.remove` (`{ file: nom du fichier retiré }`), `company.look`, `company.logo`, `question.answer`, `question.dismiss`. `closeRequest` : `entity "request"`, `entityId id`, action `request.close`.
  - Dans `reports/service.ts` : `report.create` (generateNow), `report.email` (emailReport), `report.whatsapp` (markWhatsapp), entité `company`.
  - `platformJournal` : `platformOnly(s)` ; lignes de `audit_logs` dont l'auteur est un compte `is_platform` (`actor_type='staff'`) ou le système (`actor_type='system'`), hors `auth.login`, `access.denied`, `case.*` ; entreprise retrouvée par l'entité : `company` → `entity_id`, `user` → `users.company_id`, `lead` → `company_leads.company_id` (comparer `entity_id` en texte, jamais de conversion en uuid qui planterait) ; garder seulement les lignes avec une entreprise, plus `plan.save` et `request.close` ; filtre `slug` sur l'entreprise retrouvée ; tri `at desc, id desc` ; `who` = nom du compte, ou « Automatique » pour le système ; `detail` = `metadata->>'file'`.

- [ ] **Step 4: Run** `npx vitest run tests/pilotage.test.ts tests/entreprises.test.ts tests/rapports.test.ts` — Expected: PASS.

---

### Task 3: Console `/plateforme` (tableau de bord, état, journal)

**Files:**
- Create: `src/components/console/platform-home.tsx` (écran Tableau de bord)
- Create: `src/components/console/platform-journal.tsx` (écran Journal)
- Create: `src/components/console/health-badge.tsx` (`HealthBadge({ health }: { health: Health })`)
- Modify: `src/components/console/platform-console.tsx` (menu, vues, colonne État, filtre)
- Modify: `src/app/plateforme/page.tsx` (charge `platformHome`, `withHealth`, `platformJournal`)

**Interfaces:**
- Consumes: Task 1 `PlatformHome`, `CompanyLine`, `Health` ; Task 2 `JournalLine`, `JOURNAL`.
- Produces: `View = "tableau" | "entreprises" | "abonnements" | "demandes" | "journal"` dans `platform-console.tsx` ; `?vue=` accepte ces cinq valeurs (défaut `tableau`) ; `?entreprise=<slug>` filtre le journal (rechargement serveur).

- [ ] **Step 1:** `HealthBadge` : badge arrondi, icône `CheckCircle2` (ok, vert), `AlertTriangle` (watch, ambre), `XCircle` (blocked, rouge) + texte `health.reason`, `data-testid="health"`.
- [ ] **Step 2:** `PlatformHome` (props `home: PlatformHome; recent: JournalLine[]; go(v)`), sur le modèle de `src/components/space/home-view.tsx` : quatre cartes KPI (`data-testid="kpi-<libellé>"` : « Revenus du mois » en `x FCFA`, `0 FCFA` compris, sous-texte « paiements notés ce mois »), « Entreprises actives » (sous-texte « N suspendue(s) »), « Conversations » (« 30 derniers jours »), « À renouveler » ; `ColumnChart` « Conversations par jour, 30 derniers jours » (`every` 5) ; carte « À faire » (lignes `data-testid="todo-<clé>"`, masquées à 0, « Tout est à jour. » sinon, chaque ligne est un bouton vers la vue) ; carte « Entreprises les plus actives » (lien `/plateforme/<slug>`, `HealthBadge`) ; carte « Dernières actions » (5 lignes, bouton « Tout le journal »).
- [ ] **Step 3:** `PlatformJournal` (props `lines: JournalLine[]; companies: { slug: string; name: string }[]; slug: string | null`) : `select` « Entreprise » (Toutes + chaque entreprise) qui navigue vers `/plateforme?vue=journal&entreprise=<slug>` ; tableau Date (jour + heure, fr-FR), Qui, Action, Entreprise (lien), détail en petit sous l'action ; lignes `data-testid="journal-line"` ; vide : « Aucune action pour l'instant. »
- [ ] **Step 4:** `platform-console.tsx` : menu Plateforme = Tableau de bord (`LayoutDashboard`), Entreprises, Abonnements, Demandes, Journal (`ScrollText`) ; en-têtes `HEAD` pour `tableau` (« Tableau de bord », « Toutes les entreprises d'un coup d'œil : revenus, activité et ce qui attend votre action. ») et `journal` (« Journal », « Ce que l'administration générale a fait, et ce qui s'est fait automatiquement. ») ; la cloche mène au tableau de bord ; les quatre KPI actuels de l'écran Entreprises sont retirés (ils sont sur le tableau de bord) ; colonne État → `HealthBadge` ; boutons de filtre au-dessus du tableau « Toutes · À surveiller · Bloquées » (`btn-group`, filtre client sur `health.tone`).
- [ ] **Step 5:** `page.tsx` : lit `vue` et `entreprise`, appelle `platformHome(staff)`, `withHealth(companies, billing.rows, localDate())`, `platformJournal(staff, { slug: entreprise })` (et `platformJournal(staff, { limit: 5 })` pour le tableau de bord) ; passe le tout à `PlatformConsole`.
- [ ] **Step 6: Run** `npx tsc --noEmit && npx eslint src` — Expected: aucune erreur.

---

### Task 4: Installation guidée

**Files:**
- Create: `src/components/console/install-steps.tsx`
- Modify: `src/components/console/company-console.tsx`
- Modify: `src/app/plateforme/[slug]/page.tsx`
- Modify: `src/components/console/platform-console.tsx` (création → mode installation)

**Interfaces:**
- Consumes: `Dashboard` (`files`, `company.hasLogo`, `company.contact`, `stats.chats`), `business.team`, `business.billing`.
- Produces:
  - `export const INSTALL: { view: View; label: string }[]` = `[fichiers « Fichiers », apparence « Apparence », acces « Gérant », abonnement « Abonnement », partager « Lien »]`
  - `export function installDone(x: { files: number; hasLogo: boolean; contact: string | null; owners: number; hasSubscription: boolean; chats: number }): boolean[]` (5 valeurs dans l'ordre de `INSTALL` : fichier ≥ 1 ; logo ou contact ; un gérant actif ; un abonnement ; `chats > 0`)
  - `CompanyConsole` reçoit `install: boolean`.

- [ ] **Step 1: Write the failing test** dans `tests/pilotage.test.ts` :

```ts
it("coche les étapes de l'installation", () => {
  expect(installDone({ files: 0, hasLogo: false, contact: null, owners: 0, hasSubscription: false, chats: 0 })).toEqual([false, false, false, false, false]);
  expect(installDone({ files: 1, hasLogo: false, contact: "Accueil 90 00 00 00", owners: 1, hasSubscription: true, chats: 2 })).toEqual([true, true, true, true, true]);
  expect(INSTALL.map((s) => s.label)).toEqual(["Fichiers", "Apparence", "Gérant", "Abonnement", "Lien"]);
});
```

`install-steps.tsx` ne doit rien importer de serveur (fonction pure + composant) pour pouvoir être testé.

- [ ] **Step 2: Run** `npx vitest run tests/pilotage.test.ts` — Expected: FAIL (module introuvable).
- [ ] **Step 3: Implement** `installDone`, `INSTALL` et le composant `InstallBar({ view, done, go, finish })` : liste numérotée (`nav aria-label="Installation"`, étape courante `aria-current="step"`, étape faite cochée), puis « Étape précédente », « Passer », « Étape suivante » (`btn-primary` si l'étape est faite, sinon `btn-white`) ; à la dernière étape, « Terminer » appelle `finish`.
- [ ] **Step 4:** `[slug]/page.tsx` lit `installer` (`"1"` → `install: true`, jamais pour Airtel). `company-console.tsx` : en mode installation, `InstallBar` sous le titre sur les vues de `INSTALL` ; `go` garde `installer=1` dans l'adresse ; `finish` → Vue d'ensemble sans `installer`. La liste « Mise en route » de la Vue d'ensemble reprend les cinq étapes de `INSTALL` (libellés plus parlants gardés : « Déposer un fichier », « Ajouter le logo ou le contact », « Créer le compte du gérant », « Enregistrer l'abonnement », « Remettre le lien ») et, tant qu'elle n'est pas complète, un bouton « Continuer l'installation » ouvre `?installer=1&vue=<première étape non faite>` (Airtel : pas de bouton, étapes Gérant/Abonnement absentes).
- [ ] **Step 5:** `platform-console.tsx` : après « Créer le chat », `router.push(/plateforme/<slug>?installer=1&vue=fichiers)`.
- [ ] **Step 6: Run** `npx vitest run tests/pilotage.test.ts && npx tsc --noEmit && npx eslint src` — Expected: PASS, aucune erreur.

---

### Task 5: Parcours e2e, documentation, vérification complète

**Files:**
- Modify: `e2e/saas.mjs`
- Modify: `README.md`, `docs/ARCHITECTURE.md`

- [ ] **Step 1:** Adapter `e2e/saas.mjs` au nouvel accueil (`/plateforme` ouvre le tableau de bord ; les sélecteurs de la liste passent par `?vue=entreprises`) et ajouter une étape « poste de pilotage » :
  - l'administration crée une entreprise : elle arrive en mode installation (`nav[aria-label="Installation"]` visible, étape Fichiers courante), dépose un fichier, clique « Étape suivante » jusqu'à « Lien », puis « Terminer » → Vue d'ensemble sans barre ;
  - le tableau de bord montre `kpi-Conversations` ≥ 1, la courbe, « À faire » ;
  - la liste des entreprises montre un `data-testid="health"` par ligne ; le filtre « Bloquées » ne garde que les entreprises suspendues ;
  - le journal contient « Fichier ajouté » pour l'entreprise créée ; filtré sur elle, toutes les lignes la nomment ;
  - captures `saas-30-tableau-de-bord`, `saas-31-installation`, `saas-32-journal` (bureau) et `saas-33-tableau-mobile`.
- [ ] **Step 2:** README (section « Le chat d'une entreprise » : tableau de bord, états, installation guidée, journal) et ARCHITECTURE (`src/server/platform`, nouvelles actions tracées).
- [ ] **Step 3: Run** (en parallèle) `npx tsc --noEmit`, `npx eslint src tests e2e` ; puis `npx vitest run` seul ; puis `npm run build` ; puis `node e2e/saas.mjs`, `node e2e/reel.mjs`, `node e2e/parcours.mjs` (ports différents, en parallèle). Expected : tout vert ; regarder les captures 30 à 33.
