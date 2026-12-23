# Espace entreprise — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Donner à chaque entreprise un espace `/espace` structuré comme celui d'Airtel (tableau de bord, conversations, questions, demandes de rappel, rapports, indicateurs, équipe, journal), avec ses propres comptes.

**Architecture:** Rôles `owner`/`member` sur `users` (déjà rattachés à `company_id`). Services serveur dans `src/server/space/` qui filtrent toujours sur `s.companyId` de la session. Pages serveur Next sous `src/app/espace/`, coquille Bootstrap partagée avec la console. Une route `POST /api/espace` (union discriminée zod) pour les actions.

**Tech Stack:** Next.js 16, React 19, TypeScript strict, Bootstrap 5 (`.bs`), PGlite, zod 4, Vitest, playwright-core.

**Spec:** `docs/superpowers/specs/2026-12-24-espace-entreprise-design.md`

## Global Constraints

- Français, phrases courtes. Aucune mention de prototype.
- Une entreprise ne lit jamais les données d'une autre : toute requête de `src/server/space` filtre sur `s.companyId`.
- `owner` : tout l'espace. `member` : pas de page Équipe ni Journal, pas d'action sur les comptes.
- Chat suspendu (`companies.is_active=false`) : connexion refusée et session ignorée pour `owner`/`member`.
- Rappel : nom 2–80, téléphone 6–20 caractères `[0-9 +().-]`, accord obligatoire ; 3 par heure et par client ; effacé 30 jours après sa création.
- Texte d'accord exact : « J'accepte que {nom} me rappelle à ce numéro. Il est effacé après 30 jours. »
- Pas de commit ni de push sans l'accord de l'utilisateur.

## Review Focus

1. Un `member` appelle une action d'équipe par l'API → 403 (test Task 3).
2. Gérant de A demande la conversation d'id de B → introuvable (test Task 2).
3. Demande de rappel sur une entreprise suspendue ou Airtel → refusée (test Task 4).
4. Compte d'entreprise ouvrant `/agent` ou `/plateforme` → renvoyé vers `/espace` (e2e Task 6).
5. Gérant qui se désactive lui-même → refusé (test Task 3).

---

### Task 1: Rôles et connexion

**Files:** Create `supabase/migrations/20261225000008_espace.sql`; Modify `src/server/auth/staff.ts`; Test `tests/espace.test.ts`

**Interfaces — Produces:** `Role` gagne `"member"`; `homeOf(s: Pick<Staff,"platform"|"role">)` → `/espace` pour owner/member; `COMPANY_ROLES: Role[] = ["owner","member"]`; `requireCompanyPage(next: string, roles?: Role[]): Promise<Staff>`; `requireCompanyApi(roles?: Role[]): Promise<Staff>`.

Migration : `alter type user_role add value 'member'` (fichier à part si nécessaire pour la transaction), contrainte `users_check` élargie à `member`, table `company_leads (id uuid, company_id, name, phone, question, status new|done, created_at, done_at, done_by)` RLS activée sans règle.

- [ ] Test : un gérant créé en base pour une entreprise s'authentifie, `homeOf` vaut `/espace` ; après suspension de l'entreprise `authenticate` échoue et `staffFromToken` renvoie null.
- [ ] Implémenter (jointure `companies` dans `authenticate`/`staffFromToken` : `is_active or role not in owner/member`).
- [ ] `npx vitest run tests/espace.test.ts` → PASS.

### Task 2: Lecture de l'activité

**Files:** Create `src/server/space/service.ts`; Test `tests/espace.test.ts`

**Interfaces — Produces:**
- `spaceHome(s, today?) → { company: Company; periods: { day, week, month: Figures & { missed: number } }; daily: { day: string; chats: number }[] /* 30 jours */; top: {q,n}[]; sub: { status: SubStatus; plan: string|null; endsOn: string|null }; open: { questions: number; leads: number } }`
- `spaceConversations(s, page=0) → { id, startedAt, lastActiveAt, questions, missed }[]` (25 par page, hors essais et effacées)
- `spaceConversation(s, id) → { id, startedAt, messages: { role, content, unanswered, createdAt }[] } | null` ; journalise `space.conversation.read`
- `spaceQuestions(s) → { text, times }[]` ; `spaceAnswer(s, question, answer)` ; `spaceDismiss(s, question)` (réutilisent la logique de `teachAnswer`/`dismissQuestion`, sans `platformOnly`, rôle owner/member)
- `spaceReports(s, base) → ReportRow[]`
- `spaceTrend(s, weeks=12) → { week: string; chats; questions; answered: number|null }[]`
- `spaceJournal(s) → { at, who, action, success }[]` (owner seulement, actions des comptes de l'entreprise, 100 dernières)

- [ ] Tests : chiffres d'accueil sur conversations connues ; gérant de A ne lit pas une conversation de B (null) ; `spaceAnswer` → le chat répond ensuite ; un `member` appelle `spaceJournal` → forbidden.
- [ ] Implémenter. `npx vitest run tests/espace.test.ts` → PASS.

### Task 3: Équipe

**Files:** Create `src/server/space/team.ts`; Test `tests/espace.test.ts`

**Interfaces — Produces:** `teamOf(s) → { id, fullName, email, role, active, lastLogin: Date|null }[]` ; `addMember(s, { fullName, email, role: "owner"|"member" }) → password` ; `resetMember(s, id) → password` ; `setMemberActive(s, id, active)`. Permis : `s.role==="owner"` (son entreprise) ou `s.platform` avec `s.companyId` donné par `managerFor`.

- [ ] Tests : la plateforme crée le gérant (mot de passe renvoyé, connexion OK) ; le gérant crée un employé ; l'employé appelle `addMember` → forbidden ; le gérant se désactive lui-même → conflict ; id d'un compte d'une autre entreprise → not_found.
- [ ] Implémenter. PASS.

### Task 4: Demande de rappel

**Files:** Create `src/server/space/leads.ts`, `src/app/api/c/[slug]/rappel/route.ts`; Modify `src/server/companies/chat.ts` (payload `callback: true` si sans réponse et moteur standard), `src/server/conversation/service.ts` (`MessagePayload.callback?: boolean`), `src/components/chat.tsx` (bouton « Être rappelé » + formulaire), `src/server/scheduler.ts` (purge), `src/app/c/[slug]/donnees/page.tsx` (mention) ; Test `tests/espace.test.ts`

**Interfaces — Produces:** `addLead(slug, clientKey, { name, phone, question, consent: true })` ; `spaceLeads(s) → { id, name, phone, question, status, createdAt }[]` ; `setLeadDone(s, id, done)` ; `purgeLeads() → number`.

- [ ] Tests : sans réponse → payload `callback` ; lead ajouté puis visible par le gérant, pas par une autre entreprise ; question masquée ; 4e demande dans l'heure → rate_limited ; entreprise suspendue ou Airtel → refus ; `purgeLeads` efface après 30 jours.
- [ ] Implémenter. PASS.

### Task 5: Pages de l'espace et accès depuis la plateforme

**Files:** Create `src/app/espace/**/page.tsx` (8 pages), `src/components/space/*` (coquille, vues), `src/app/api/espace/route.ts`; Modify `src/components/console/company-console.tsx` + `views.ts` (vue « acces »), `src/app/api/plateforme/route.ts` (team-add, team-reset, team-active), `src/app/plateforme/[slug]/page.tsx`, `src/app/connexion` (redirection via `homeOf`).

- [ ] tsc + eslint propres.

### Task 6: Parcours et documentation

**Files:** Modify `e2e/saas.mjs`, `README.md`, `docs/ARCHITECTURE.md`, `docs/SECURITE.md`.

Étapes e2e : la plateforme crée le gérant ; le client demande un rappel depuis le chat ; le gérant se connecte → `/espace`, voit les chiffres, lit la conversation, répond à la question (le chat retient), traite la demande, crée un employé ; l'employé n'a ni Équipe ni Journal ; `/plateforme` et `/agent` renvoient vers `/espace` ; vue téléphone.

- [ ] `npm run build`, puis `node e2e/saas.mjs`, `node e2e/reel.mjs`, `node e2e/parcours.mjs` → toutes les étapes ; `npx vitest run` → tout passe.
