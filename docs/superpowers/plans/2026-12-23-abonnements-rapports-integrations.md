# Abonnements, rapports et intégrations — plan de mise en œuvre

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Le super admin gère abonnements et paiements, envoie des rapports (e-mail automatique, WhatsApp en un clic) et installe le chat sur un site web, Telegram et WhatsApp.

**Architecture:** Trois modules serveur indépendants (`billing`, `reports`, `channels`) sur des tables lues seulement par le serveur après `platformOnly`. Une minuterie (`scheduler.ts`) suspend les abonnements expirés et produit les rapports. L'interface ajoute des vues Bootstrap à la console existante.

**Tech Stack:** Next.js 16 (webpack), React 19, PGlite/PostgreSQL, zod 4, Vitest, playwright-core, `nodemailer` (nouvelle dépendance, JavaScript pur).

**Spec:** `docs/superpowers/specs/2026-12-23-abonnements-rapports-integrations-design.md`

## Global Constraints

- Textes de l'interface en français simple ; pas de mention « prototype ».
- Aucun secret dans le navigateur, une URL ou un rapport. Secrets des canaux chiffrés AES-256-GCM, clé dérivée de `APP_SECRET`.
- Nouvelles tables : RLS activée, aucune règle pour `app_user` ; accès par `asSystem` après `platformOnly(s)`.
- Airtel (`AIRTEL`) n'est jamais suspendu. Telegram/WhatsApp : moteur `standard` seulement.
- Fuseau `Africa/Niamey` (`config.timezone`), dates d'abonnement au format `YYYY-MM-DD`.
- Formules par défaut : Essai 14 jours (prix 0, essai), Mensuel 30 jours (prix à fixer), Annuel 365 jours (prix à fixer).
- « Expire bientôt » = 7 jours ou moins ; suspension 7 jours après la fin ; lien de rapport valable 90 jours ; rapports à partir de 8 h.
- Pas de commit ni de push sans l'accord de l'utilisateur.
- Ne rien affirmer d'envoyé ou de connecté qui ne l'est pas : statuts réels (« E-mail non configuré », « En attente de Meta »).

## Review Focus

1. Webhook Telegram sans le bon en-tête secret → refusé, aucune réponse envoyée (test Task 4).
2. Webhook WhatsApp à signature fausse → refusé ; message non textuel → réponse « Je ne lis que les messages écrits. » (test Task 4).
3. Rapport d'une période sans conversation → zéros, part des réponses « — », pas de division par zéro (test Task 2).
4. Renouvellement : actif → commence le lendemain de la fin ; expiré → commence aujourd'hui et réactive un chat suspendu pour abonnement, pas un chat suspendu à la main (test Task 1).
5. Minuterie lancée deux fois sur la même période → un seul rapport (contrainte unique, test Task 3).

---

### Task 1: Abonnements et paiements

**Files:**
- Create: `supabase/migrations/20261224000007_saas.sql` (toutes les tables du spec : `plans` + 3 formules, `subscriptions`, `payments`, colonnes `companies.suspended_by/report_frequency/report_email/report_phone`, `company_reports` avec `unique (company_id, kind, period_start)`, `company_channels` avec `unique (company_id, kind)`)
- Create: `src/server/time.ts`, `src/server/billing/service.ts`
- Modify: `src/server/companies/service.ts` (`setActive` écrit `suspended_by = 'manual'` ou `null`)
- Test: `tests/abonnements.test.ts`

**Interfaces:**
- Produces:
  - `localDate(d?: Date): string` ; `addDays(day: string, n: number): string` ; `localHour(d?: Date): number` (dans `time.ts`)
  - `type SubStatus = "none" | "trial" | "active" | "ending" | "expired"`
  - `statusOf(sub: { endsOn: string; trial: boolean } | null, today: string): SubStatus`
  - `listPlans(s: Staff): Promise<Plan[]>` ; `savePlan(s, p: { id?: string; name: string; price: number | null; days: number; trial: boolean; active: boolean }): Promise<Plan>`
  - `subscribe(s, slug: string, v: { planId: string; startsOn?: string; note?: string }): Promise<Subscription>`
  - `addPayment(s, slug, v: { amount: number; method: PayMethod; reference: string; paidOn: string }): Promise<Payment>`
  - `companyBilling(s, slug): Promise<{ status: SubStatus; current: Subscription | null; subscriptions: Subscription[]; payments: Payment[] }>`
  - `billingOverview(s, today?: string): Promise<{ revenueMonth: number; active: number; ending: number; expired: number; rows: BillingRow[] }>` (`BillingRow` = slug, name, status, plan, endsOn, lastPayment)
  - `suspendExpired(today: string): Promise<number>` (système)

- [ ] **Step 1: Write the failing tests** — `statusOf(null)` = `"none"` ; fin = aujourd'hui+8 → `"active"`, +7 → `"ending"`, −1 → `"expired"`, essai → `"trial"` ; `subscribe` Mensuel le 2026-12-24 → fin `2027-01-22` ; renouvellement d'un actif → début = fin+1 ; agent (non plateforme) → `forbidden` ; `addPayment` 25 000 → `revenueMonth` 25000 ; `suspendExpired` à fin+8 suspend (`suspended_by='subscription'`), pas à fin+7, jamais Airtel ; renouvellement après expiration → début aujourd'hui et chat réactivé, mais un chat suspendu à la main reste suspendu.
- [ ] **Step 2:** `npx vitest run tests/abonnements.test.ts` → FAIL (module absent).
- [ ] **Step 3:** Migration, `time.ts` (via `Intl.DateTimeFormat` et `config.timezone`), `billing/service.ts`. Fin = début + jours − 1.
- [ ] **Step 4:** Même commande → PASS ; `npx vitest run tests/entreprises.test.ts` → PASS.

### Task 2: Rapports

**Files:**
- Create: `src/server/reports/service.ts`, `src/server/mail.ts`
- Modify: `src/server/crypto.ts` (`reportToken(id: string): string` = `${id}.${derive("report", id) 16 octets base64url}` ; `encryptSecret(plain: string): string` ; `decryptSecret(box: string): string`)
- Modify: `src/server/config.ts` (`smtp`, `reportHour` = `REPORT_HOUR` ou 8, `telegramApi`, `whatsappApi`)
- Modify: `package.json` (`nodemailer`, `@types/nodemailer`)
- Test: `tests/rapports.test.ts`

**Interfaces:**
- Produces:
  - `type ReportData = { chats: number; questions: number; answered: number | null; missed: string[]; top: { q: string; n: number }[]; previous: { chats: number; questions: number; answered: number | null } }` (`answered` en %, `null` sans question)
  - `computeReport(companyId: string, from: Date, to: Date): Promise<ReportData>`
  - `generateReport(companyId: string, kind: "daily" | "weekly" | "manual", from: Date, to: Date): Promise<ReportRow | null>` (`null` si la période existe déjà)
  - `ReportRow = { id; kind; from: Date; to: Date; createdAt: Date; emailedAt: Date | null; emailError: string | null; whatsappAt: Date | null; link: string }`
  - `listReports(s, slug, base: string): Promise<{ settings: ReportSettings; reports: ReportRow[]; mail: boolean }>` ; `setReportSettings(s, slug, v: ReportSettings)` (`{ frequency: "none" | "daily" | "weekly"; email: string; phone: string }`)
  - `generateNow(s, slug, span: "today" | "week", base: string)` ; `emailReport(s, slug, id, base): Promise<ReportRow>` ; `markWhatsapp(s, slug, id)`
  - `whatsappText(name: string, r: ReportRow, data: ReportData): string` ; `whatsappUrl(phone: string, text: string): string`
  - `reportByToken(token: string): Promise<{ company: Company; report: ReportRow; data: ReportData } | null>` (null si mac faux ou plus de 90 jours)
  - `mailConfigured(): boolean` ; `sendMail(m: { to: string; subject: string; text: string; html: string }): Promise<void>` (`SMTP_HOST=json` → transport JSON, dernier message dans `globalThis.__asaOutbox` pour les tests)

- [ ] **Step 1: Write the failing tests** — période vide → `{ chats: 0, questions: 0, answered: null }` ; après 3 questions dont 1 sans réponse → `answered` 67, `missed` contient la question ; les essais (`is_test`) ne comptent pas ; `top` regroupe deux fois la même question (casse ignorée) ; `reportByToken` refuse un mac modifié ; `generateReport` deux fois même période → second `null` ; `emailReport` avec `SMTP_HOST=json` remplit `__asaOutbox` (sujet contient le nom de l'entreprise, texte contient le lien) et `emailedAt` ; sans SMTP → erreur « E-mail non configuré » ; `encryptSecret`/`decryptSecret` aller-retour, et le texte chiffré ne contient pas le secret.
- [ ] **Step 2:** `npx vitest run tests/rapports.test.ts` → FAIL.
- [ ] **Step 3:** Implémenter ; questions = messages `client` des conversations non test de l'entreprise dans `[from, to)` ; période précédente = même durée juste avant.
- [ ] **Step 4:** → PASS.

### Task 3: Minuterie

**Files:**
- Create: `src/server/scheduler.ts`
- Modify: `src/instrumentation.ts` (démarre la minuterie sauf `SCHEDULER=off`), `src/app/api/maintenance/route.ts` (appelle aussi `tick`)
- Test: ajouter à `tests/rapports.test.ts`

**Interfaces:**
- Consumes: `suspendExpired`, `generateReport`, `emailReport` (variante système `emailReportById(id, base)`)
- Produces: `tick(now?: Date): Promise<{ suspended: number; reports: number }>` ; `startScheduler(): void` (toutes les 10 min, `unref`, une seule fois par processus)

- [ ] **Step 1: Failing tests** — entreprise `daily` : `tick` à 7 h → 0 rapport ; à 9 h → 1 rapport pour la veille ; second `tick` → 0 ; `weekly` : un lundi 9 h → 1 rapport de la semaine précédente, un mardi → 0.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter (base des liens : `config.appUrl` ou `http://localhost:3000`). **Step 4:** PASS.

### Task 4: Canaux Telegram et WhatsApp

**Files:**
- Create: `src/server/channels/service.ts`, `src/server/channels/reply.ts`
- Create: `src/app/api/canaux/telegram/[id]/route.ts` (POST), `src/app/api/canaux/whatsapp/[id]/route.ts` (GET texte brut, POST)
- Test: `tests/canaux.test.ts` (faux serveur HTTP local pour `TELEGRAM_API_URL` et `WHATSAPP_API_URL`)

**Interfaces:**
- Produces:
  - `ChannelView = { kind: "telegram" | "whatsapp"; status: "pending" | "connected"; label: string; webhook: string; verifyToken?: string }`
  - `listChannels(s, slug, base): Promise<ChannelView[]>` ; `connectTelegram(s, slug, token, base): Promise<ChannelView>` (refuse si `base` n'est pas `https://` : « Telegram a besoin d'une adresse https publique. ») ; `saveWhatsapp(s, slug, v: { phoneNumberId; accessToken; appSecret; display }, base)` ; `removeChannel(s, slug, kind)`
  - `telegramUpdate(companyId, secret: string | null, update: unknown): Promise<boolean>` ; `whatsappVerify(companyId, mode, token, challenge): Promise<string | null>` ; `whatsappUpdate(companyId, raw: string, signature: string | null): Promise<boolean>`
  - `channelAnswer(company: Company, kind, chatId: string, text: string): Promise<string>` (dans `reply.ts` ; clé client `canal:` + HMAC ; nouvelle conversation après 24 h ou sur `/start` ; texte sans Markdown ; limite 30 messages / 10 min par discussion)

- [ ] **Step 1: Failing tests** — `connectTelegram` appelle `getMe` et `setWebhook` (avec `secret_token`) sur le faux serveur ; update avec bon secret → `sendMessage` reçu contenant la réponse du fichier ; mauvais secret → `false`, aucun envoi ; chat Airtel → refus « réservé aux chats standard » ; WhatsApp : `whatsappVerify` bon jeton → challenge et statut `connected` ; POST signé → envoi à `/{phoneNumberId}/messages` ; signature fausse → `false` ; message image → « Je ne lis que les messages écrits. » ; le jeton n'apparaît jamais dans `listChannels`.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.

### Task 5: Routes, rapport public, widget site web

**Files:**
- Modify: `src/app/api/plateforme/route.ts` (types `plan`, `subscribe`, `payment`, `reports`, `report-now`, `report-email`, `report-whatsapp`, `telegram`, `whatsapp`, `channel-remove` ; tous avec `slug` sauf `plan`)
- Create: `src/app/rapport/[token]/page.tsx` (Tailwind, `robots: noindex`, imprimable ; 404 si `reportByToken` null)
- Create: `src/app/c/[slug]/widget.js/route.ts` (JS : bouton rond couleur de l'entreprise, cadre 400×640 vers `/c/slug?integre=1`, plein écran sous 480 px, `allow="geolocation"` ; entreprise absente ou suspendue → script vide 404)
- Modify: `next.config.ts` (règle par défaut `missing: [{ type: "query", key: "integre" }]` ; règle `/c/:slug` avec `has` `integre` → `frame-ancestors *`, sans `X-Frame-Options`)
- Modify: `src/server/auth/client.ts` (si `cookieSecure()` : `sameSite: "none", partitioned: true`)
- Test: `e2e/saas.mjs` (Task 7)

- [ ] **Step 1:** Implémenter. **Step 2:** `npx tsc --noEmit` et `npx eslint src` → aucune erreur.

### Task 6: Console du super admin

**Files:**
- Create: `src/components/console/platform-billing.tsx` (vue « Abonnements » : 4 chiffres, tableau, carte « Formules »)
- Create: `src/components/console/billing-view.tsx`, `reports-view.tsx`, `integrate-view.tsx`
- Modify: `views.ts` (ajoute `"integrer" | "abonnement" | "rapports"`), `company-console.tsx`, `platform-console.tsx` (onglet + colonne « Abonnement »), `src/app/plateforme/page.tsx`, `src/app/plateforme/[slug]/page.tsx`
- Test : `data-testid` `sub-status`, `report`, `widget-code`

- [ ] **Step 1:** Implémenter. **Step 2:** tsc + eslint propres.

### Task 7: Parcours, documentation

**Files:**
- Modify: `e2e/saas.mjs` — étapes : souscrire Mensuel + paiement 25 000 F → « Actif » et revenus 25 000 F ; rythme hebdomadaire + e-mail, « Générer maintenant » → lien du rapport ouvert sans session (chiffres visibles), bouton WhatsApp = `wa.me` ; widget collé dans une page servie sur un autre port → bouton, cadre, question, réponse ; suspension → `widget.js` 404.
- Modify: `README.md`, `docs/ARCHITECTURE.md`, `docs/SECURITE.md`, `.env.example` (`SMTP_*`, `REPORT_HOUR`, `SCHEDULER`, `TELEGRAM_API_URL`, `WHATSAPP_API_URL`)

- [ ] **Step 1:** Implémenter. **Step 2:** `npm run build` puis `node e2e/saas.mjs`, `node e2e/reel.mjs`, `node e2e/parcours.mjs` (en parallèle) → toutes les étapes réussies ; `npx vitest run` → tout passe.
