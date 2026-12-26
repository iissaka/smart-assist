# Architecture

## Vue d'ensemble

Une application Next.js (TypeScript, Tailwind) et une base PostgreSQL. Les trois espaces partagent le même serveur, mais pas les mêmes droits.

```
Client ──► Conseiller ──► Moteur de parcours ──► Dossier ──► Dashboard agent
                │                │
                ▼                ▼
         Modèle de langage   Points de service
         + documents validés
```

| Dossier | Rôle |
|---|---|
| `src/app/(client)` | Conseiller, page de l'idée, guide |
| `src/app/(staff)` | Dashboard, dossiers, indicateurs, administration |
| `src/app/api` | Routes HTTP : contrôle de l'origine, validation, appel d'un service |
| `src/server/workflow` | Moteur de parcours : questions, étapes, vérifications, priorité |
| `src/server/ai` | Réseau de neurones du projet (`brain/`), apprentissage, contrat `LlmProvider`, modèle ouvert facultatif |
| `src/server/rag` | Documents, découpage, recherche |
| `src/server/cases` | Dossiers, accord, traitement, conservation |
| `src/server/locations` | Points, horaires, distances, quartiers du Niger, images de carte |
| `src/server/security` | Masquage, détection d'injection, contrôle des sorties, journal, limites |
| `supabase/migrations` | Schéma et règles d'accès |

## Entreprises

| Élément | Rôle |
|---|---|
| `companies` | Nom, adresse `/c/slug`, couleur, logo, contact, moteur (`standard` ou `visits`), actif ou suspendu |
| `company_requests` | Demandes reçues sur `/demande` : entreprise, nom, contact, activité |
| `company_files`, `company_passages` | Fichiers déposés, découpés en réponses possibles. Le fichier d'origine n'est pas gardé |
| `src/server/companies/extract.ts` | Lit PDF, Word, Excel, CSV et texte. Écarte les passages qui tentent de donner des ordres à l'IA |
| `src/server/companies/search.ts` | Recherche dans les passages : fautes de frappe, synonymes, nom du fichier |
| `src/server/companies/chat.ts` | Compose la réponse, ou dit qu'elle manque |

Moteur `standard` : le chat répond avec les fichiers. Moteur `visits` (Airtel) : il cherche d'abord dans les fichiers déposés, puis suit le parcours guidé avec localisation, points de service et dossiers.

L'administration générale (`/plateforme`, `/plateforme/slug`, `src/components/console`) utilise Bootstrap 5, compilé par Sass et enfermé dans la classe `.bs` : il ne touche pas au chat client, écrit avec Tailwind. Les couleurs de l'entreprise remplacent celles de Bootstrap par des variables CSS.

Chaque requête porte l'identifiant de l'entreprise, et les règles de la base (RLS) bloquent la lecture des données d'une autre. Seul un administrateur marqué `users.is_platform` crée, règle ou suspend un chat : `requirePlatformApi` le vérifie, puis `managerFor` cible l'entreprise choisie. Une entreprise a ses propres comptes (voir « Espace de l'entreprise ») ; les anciens comptes `owner` d'avant la plateforme restent désactivés (migration `20261223000006_platform.sql`). L'index de recherche est en mémoire et se relit quand le numéro `revision` change.

## Poste de pilotage

| Élément | Rôle |
|---|---|
| `src/server/platform/overview.ts` | `healthOf` (état vert, orange, rouge et sa raison), `withHealth`, `platformHome` (tableau de bord) |
| `src/server/platform/journal.ts` | `platformJournal` : actions des comptes `is_platform` et du système, entreprise retrouvée par l'entité tracée (`company`, `user`, `lead`) |
| `src/components/console/platform-home.tsx`, `platform-journal.tsx`, `health-badge.tsx` | Écrans Tableau de bord et Journal, badge d'état |
| `src/components/console/install-steps.ts`, `install-bar.tsx` | Installation guidée : `/plateforme/<slug>?installer=1&vue=…` |

Actions tracées en plus pour le journal : `file.add`, `file.remove` (nom du fichier), `company.look`, `company.logo`, `question.answer`, `question.dismiss`, `request.close`, `report.create`, `report.email`, `report.whatsapp`. Les réglages tournent sous le rôle restreint, qui ne peut pas écrire dans `audit_logs` : la trace passe par `asSystem` après le réglage.

## Espace de l'entreprise

Migration `20261225000008_espace.sql`.

| Élément | Rôle |
|---|---|
| Rôles `owner` (gérant) et `member` (employé) | Comptes rattachés à une entreprise, sans point de service. `homeOf` les envoie sur `/espace` |
| `company_leads` | Demandes de rappel : nom, numéro, question masquée, état (`new`, `done`). RLS active sans règle : lues par le code serveur après contrôle |
| `src/server/space/service.ts` | Tableau de bord, indicateurs, conversations, questions, rapports, journal. `inSpace` vérifie le rôle, `ownerOnly` le gérant |
| `src/server/space/team.ts` | Comptes de l'entreprise : création (mot de passe tiré au hasard), nouveau mot de passe, désactivation. Utilisé par le gérant et par l'administration générale (onglet Accès à l'espace) |
| `src/server/space/leads.ts` | Demandes de rappel : création avec accord obligatoire, 3 par heure et par client, 20 par heure et par adresse, purge après 30 jours |
| `/api/espace` | Seule route d'écriture de l'espace. `requireCompanyApi` refuse tout autre compte |
| `src/app/espace`, `src/components/space` | Pages et composants, même console Bootstrap que l'administration |

Toutes les lectures filtrent par `company_id` de la session. Une entreprise suspendue ferme la connexion et les sessions de ses comptes (`OPEN` dans `src/server/auth/staff.ts`). Les comptes Airtel (agents, superviseurs, administrateurs) n'utilisent pas l'espace.

## Abonnements, rapports et canaux

Migration `20261224000007_saas.sql`. Les nouvelles tables ont la RLS active sans règle : seul le code serveur de la plateforme (`asSystem`, après `requirePlatformApi`) les lit.

| Élément | Rôle |
|---|---|
| `plans` | Formules : nom, prix (vide : à fixer), durée en jours, essai, proposée ou non |
| `subscriptions` | Abonnement d'une entreprise. Nom, prix et essai de la formule y sont recopiés. Dates `starts_on`, `ends_on` (jours, heure de Niamey) |
| `payments` | Paiements notés à la main : montant, moyen, référence, date. Rien n'est encaissé |
| `companies.suspended_by` | `manual` ou `subscription` : un nouvel abonnement ne réactive que le second cas |
| `companies.report_*` | Rythme (`none`, `daily`, `weekly`), e-mail et numéro WhatsApp de l'entreprise |
| `company_reports` | Rapports produits : chiffres en `jsonb`, dates d'envoi. Un seul par entreprise, type et période |
| `company_channels` | Bot Telegram ou numéro WhatsApp : partie publique, secrets chiffrés, état |
| `src/server/billing` | Statut (actif, essai, à renouveler, expiré), renouvellement, paiements, vue d'ensemble, suspension |
| `src/server/reports` | Calcul, lien privé, e-mail, message WhatsApp |
| `src/server/channels` | Connexion des canaux, réception des messages, réponse en texte simple |
| `src/server/scheduler.ts` | Minuterie lancée par `instrumentation.ts`, toutes les 10 minutes |
| `src/server/time.ts` | Dates du jour et heures dans le fuseau `Africa/Niamey` |

**La minuterie.** `tick()` efface les demandes de rappel de plus de 30 jours, suspend les chats dont l'abonnement est fini depuis plus de 7 jours (jamais Airtel), puis, à partir de `REPORT_HOUR`, prépare le rapport de la veille (rythme quotidien) ou de la semaine passée le lundi (rythme hebdomadaire) et l'envoie par e-mail si SMTP est réglé. La contrainte d'unicité empêche un double rapport si deux passages se chevauchent. `POST /api/maintenance` lance aussi un passage. Elle tourne dans le processus du serveur : un hébergement qui endort le serveur doit appeler cette route.

**Le lien de rapport.** `/rapport/<id>.<signature>` : la signature est un HMAC de l'identifiant avec `APP_SECRET`, recalculé à chaque lecture, jamais stocké. Le rapport n'est plus servi après 90 jours. Il ne contient que des chiffres et des questions de clients, numéros et codes déjà masqués.

**Le module du site web.** `/c/<slug>/widget.js` ajoute une bulle qui ouvre `/c/<slug>?integre=1` dans un cadre. Seule cette adresse accepte d'être affichée dans un autre site (`frame-ancestors *`, voir `next.config.ts`). En `https`, le cookie anonyme du client passe en `SameSite=None; Partitioned` pour fonctionner dans le cadre.

**Telegram et WhatsApp.** Les messages arrivent sur `/api/canaux/telegram/<id>` et `/api/canaux/whatsapp/<id>`. Telegram envoie un secret dans l'en-tête `x-telegram-bot-api-secret-token`, WhatsApp signe le corps (`X-Hub-Signature-256`) ; sans la bonne valeur, rien n'est lu. Chaque personne reçoit une clé anonyme (HMAC du canal et de son identifiant), une nouvelle conversation après 24 heures ou `/start`, et au plus 30 messages par 10 minutes.

## Décisions principales

**Le modèle ne pilote rien.** Le moteur de parcours est déterministe : il choisit la question suivante, le moment du transfert, la priorité et la liste des vérifications. Le modèle comprend une phrase, rédige à partir de documents validés, simplifie et résume. Il n'a aucun outil et aucun accès à la base.

**Une IA qui appartient au projet.** `src/server/ai/brain` contient un réseau de neurones écrit en TypeScript : mots, paires de mots et suites de lettres, une couche cachée, 24 sens possibles, trois réseaux dont la moyenne décide. Il s'entraîne en une vingtaine de secondes sur un ordinateur ordinaire et fonctionne hors ligne. Au-dessous de 40 % de certitude, le conseiller demande une précision. Les réponses reprennent les fiches validées. Chaque message enregistre qui l'a réellement produit.

**Une note honnête.** `control.ts` contient 84 phrases jamais montrées au réseau : il en comprend environ 87 %, contre 55 % pour les anciennes règles. Elles ont été écrites pour le projet, la vraie mesure viendra des clients. Ne recopiez jamais une phrase de contrôle dans `corpus.ts`. L'administration corrige les phrases mal comprises et relance l'entraînement. Un modèle nettement moins bon que le modèle livré est refusé.

**PostgreSQL embarqué pour la démonstration.** PGlite exécute PostgreSQL et pgvector dans le processus Node. Les migrations sont les mêmes que pour Supabase. Limite : un seul processus.

**Les droits sont dans la base.** Chaque requête s'exécute sous un rôle restreint, avec l'identité de l'appelant. Les règles d'accès par ligne s'appliquent même si un contrôle applicatif est oublié.

**Un dossier, quatre niveaux de certitude.** Déclaré par le client, expliqué par le conseiller, à vérifier, réservé à un agent habilité. Ces champs restent séparés de bout en bout.

**Pas de compte pour le client.** Un cookie anonyme suffit sur son appareil. Il reçoit un accusé (référence et QR code), jamais le dossier. L'agence traite les dossiers de son point, l'administration les lit tous.

**La position réelle vient en premier.** La page demande la position dès l'ouverture, nomme le quartier et suit la personne. Le client peut la corriger sur la carte. Elle accompagne chaque message pour que le conseiller propose les trois points les plus proches, mais n'est jamais enregistrée : seul le nom du quartier l'est. Sans position, le conseiller demande le quartier, reconnu parmi 519 lieux du Niger tirés d'OpenStreetMap.

**Le conseiller conclut d'après les réponses.** Chaque motif a sa fonction `advise` (src/server/workflow/definitions.ts) : elle décide si la réponse suffit ou si un agent est indispensable. Les questions courantes (papiers, prix, itinérance…) ont leur propre fiche validée et une réponse directe.

## Données

Les tables demandées : `users`, `service_points`, `service_hours`, `service_exceptions`, `service_catalog`, `knowledge_documents`, `conversations`, `messages`, `visit_cases`, `case_events`, `case_notes`, `consent_records`, `feedback`, `audit_logs`.

Les tables ajoutées : `service_point_services`, `knowledge_chunks`, `case_checklist_items`, `case_messages`, `staff_sessions`, `rate_limits`.

La colonne `data_origin` vaut `seed` (jeu livré), `demo_live` (essais) ou `real`. En mode démonstration, seuls les points de service repris d'une source publique sont marqués `real`. Ils s'affichent avec leur source et ne reçoivent jamais de dossier.

## États d'un dossier

```
En attente ─► Pris en charge ─► En cours ─► Terminé
                                  │  ▲
                                  ▼  │
                          Complément à vérifier
```

Un dossier peut aussi expirer, ou être annulé quand le client retire son accord. Le statut et la présence du client sont distincts. Clôturer comme « résolu » exige toutes les vérifications obligatoires.

## Recherche documentaire

1. Un document est découpé par paragraphes, puis relu par un détecteur d'instructions cachées.
2. Seul un document validé et non signalé est visible par la recherche, dans l'application comme en base.
3. Le score combine le plein texte, la couverture des mots de la question (les mots rares comptent plus) et la proximité vectorielle, avec un bonus pour le domaine en cours.
4. Sous le seuil de 0,3, le conseiller dit qu'il ne sait pas.

Les vecteurs livrés reposent sur des suites de trois lettres. Ils tolèrent les fautes de frappe, mais ne comprennent pas les synonymes. L'interface `embeddings()` permet de brancher un modèle sémantique.

## Définition des indicateurs

| Indicateur | Calcul |
|---|---|
| Arrivée → traitement | Moyenne entre l'arrivée enregistrée et le début du traitement |
| Traitement | Moyenne entre le début et la clôture, attente d'un complément comprise |
| Informations redemandées | Moyenne des minutes déclarées par l'agent à la clôture |
| Premier message → clôture | Moyenne, délai avant déplacement compris |
| Dossiers préparés | Arrivées avec un dossier préparé ÷ arrivées enregistrées |
| Dossiers retrouvés | Recherches abouties ÷ recherches par référence ou QR code |
| Résolution | Visites clôturées « résolu » ÷ visites clôturées |
| Premier contact | Visites résolues sans demande de complément ÷ visites clôturées |
| Transfert vers un agent | Conversations ayant donné un dossier ÷ conversations avec un besoin identifié |
| Satisfaction | Moyenne des notes de 1 à 5 |

Les clients non venus sont exclus des calculs de visite. Le nombre de cas accompagne chaque indicateur de la page Indicateurs.

Dans le jeu fictif, les durées des visites préparées et non préparées suivent la même loi : le tableau ne suggère donc aucun gain.

## Étendre

- **Une langue** : ajouter le code dans `src/i18n/locales.ts`. TypeScript signale ensuite les textes manquants. Ajouter les documents correspondants.
- **Un motif de visite** : compléter `src/server/workflow/definitions.ts` et le catalogue.
- **Un modèle de langage** : implémenter `LlmProvider`.
- **Une carte** : changer `MAP_TILES_URL`. Le lien d'itinéraire est dans `src/lib/maps.ts`.

## Mode réel et mode démonstration

Le mode réel est le mode par défaut. `src/server/db/seed/install.ts` crée le catalogue, les fiches, les points publics (`public-points.ts`, source OpenStreetMap) et deux comptes. Les données portent l'origine `real`. Le mode démonstration (`DEMO_MODE=true`) utilise une autre base et ses données restent marquées comme fictives.

Une agence sans services renseignés reste proposée, mais l'écran n'affirme pas qu'elle traite la demande. Sur la carte et dans la liste, un point est vert jusqu'à 5 km (`NEAR_KM`, dans `src/lib/maps.ts`), rouge au-delà.
