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

Chaque requête porte l'identifiant de l'entreprise, et les règles de la base (RLS) bloquent la lecture des données d'une autre. Seul un administrateur marqué `users.is_platform` crée, règle ou suspend un chat : `requirePlatformApi` le vérifie, puis `managerFor` cible l'entreprise choisie. Les entreprises n'ont pas de compte ; l'ancien rôle `owner` est désactivé (migration `20261223000006_platform.sql`). L'index de recherche est en mémoire et se relit quand le numéro `revision` change.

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
