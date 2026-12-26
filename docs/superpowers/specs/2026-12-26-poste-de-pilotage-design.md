# Administration générale : poste de pilotage — conception

Date : 2026-12-26. Approuvé dans la conversation (« oui vas y ») sur la proposition en quatre points ; les règles détaillées ci-dessous sont des choix de l'implémenteur, signalés comme tels.

## Intention

L'administrateur général (le propriétaire de la plateforme) contrôle toutes les entreprises depuis `/plateforme`. Aujourd'hui il a trois onglets (Entreprises, Abonnements, Demandes) : il doit ouvrir chaque entreprise pour savoir si elle va bien, et l'installation d'un chat se fait onglet par onglet sans fil conducteur. Il veut un poste de pilotage : voir d'un coup d'œil ce qui rapporte, ce qui marche et ce qui demande son action, installer une entreprise en un parcours, et retrouver qui a fait quoi.

## Objectifs

1. **Tableau de bord** : nouvel écran d'accueil de `/plateforme`, toutes entreprises confondues.
2. **État de chaque entreprise** : vert, orange ou rouge, avec la raison en toutes lettres, dans la liste des entreprises.
3. **Installation guidée** : « Nouvelle entreprise » mène, étape par étape, du nom jusqu'au lien et au QR code.
4. **Journal** : les actions de l'administration générale et les actions automatiques, avec un filtre par entreprise.

## Hors champ

- Pas de paiement en ligne, pas de nouvelle donnée financière (les chiffres viennent des paiements déjà notés).
- Pas de changement de l'espace de l'entreprise (`/espace`) ni de l'administration Airtel (`/admin`).
- Pas de suppression d'entreprise.
- Le journal ne montre pas les actions des clients ni celles des équipes des entreprises (elles ont leur propre journal dans `/espace`).

## Anti-objectifs

- Un chiffre fictif ou estimé présenté comme réel. Tout vient de la base ; une valeur absente s'affiche « — ».
- Une couleur seule pour dire l'état : toujours une icône et un texte.
- Un parcours d'installation qui bloque : chaque étape peut être passée et reprise plus tard.

## Contraintes

- Console Bootstrap existante (`src/components/console`, `console.scss`, style Able Pro), français, mobile compris.
- Données lues par le serveur après `requirePlatformPage` / `platformOnly` ; aucune nouvelle route publique.
- Le graphique réutilise `ColumnChart` (`src/components/space/column-chart.tsx`).
- Les tests unitaires tournent sur la base embarquée en mémoire ; le parcours e2e `e2e/saas.mjs` doit continuer de passer et couvrir les nouveaux écrans.

## Approches considérées

**Installation guidée**

- A. Une page assistant dédiée (`/plateforme/nouvelle`) qui recrée chaque étape (dépôt, logo, compte, formule) : parcours très propre, mais tout le dépôt de fichiers, l'apparence, les comptes et l'abonnement seraient réécrits une seconde fois.
- **B. (retenue, choix de l'implémenteur)** Le mode « installation » du réglage d'une entreprise : après « Créer le chat », on arrive sur `/plateforme/<slug>?installer=1`. Une barre d'étapes s'affiche au-dessus des écrans existants (Fichiers, Apparence, Accès, Abonnement, Partager), avec « Étape suivante » et « Passer ». Tout l'existant est réutilisé, et le même parcours se reprend plus tard depuis la Vue d'ensemble.
- C. Seulement allonger la liste « Mise en route » de la Vue d'ensemble : le moins cher, mais ce n'est pas un parcours.

**Tableau de bord** : une seule façon raisonnable, une fonction serveur qui agrège en quelques requêtes ce que `listCompanies`, `billingOverview` et `listRequests` lisent déjà, plus la courbe quotidienne.

## Conception

### Menu de `/plateforme`

Plateforme : **Tableau de bord** (nouveau, écran par défaut), Entreprises, Abonnements, Demandes, **Journal** (nouveau). Les liens Airtel restent dessous. `?vue=` accepte `tableau` (défaut), `entreprises`, `abonnements`, `demandes`, `journal`. La cloche « À traiter » renvoie au tableau de bord.

### 1. Tableau de bord

- Quatre chiffres : **Revenus du mois** (paiements notés ce mois, FCFA), **Entreprises actives** (et nombre de suspendues), **Conversations** (30 derniers jours, toutes entreprises, hors tests), **À renouveler** (abonnements qui finissent dans 7 jours ou moins, plus les expirés).
- **Courbe** : conversations par jour, 30 derniers jours, toutes entreprises (fuseau `Africa/Niamey`), avec le tableau « Voir les valeurs ».
- **À faire** (une ligne par sujet, cachée quand elle vaut zéro, chaque ligne mène à l'écran concerné) :
  - demandes de chat en attente → Demandes ;
  - abonnements qui finissent bientôt ou expirés → Abonnements ;
  - entreprises sans fichier → Entreprises ;
  - questions restées sans réponse (30 jours, toutes entreprises) → Entreprises ;
  - demandes de rappel non traitées dans les entreprises → Entreprises.
  Rien à faire : « Tout est à jour. »
- **Entreprises les plus actives** : les 5 premières par conversations sur 30 jours, avec leur état, lien vers leur réglage.
- **Dernières actions** : les 5 dernières lignes du journal, lien « Tout le journal ».

### 2. État d'une entreprise

Calculé côté serveur pour chaque entreprise, la première règle qui s'applique gagne (choix de l'implémenteur) :

| Couleur | Raison affichée | Condition |
|---|---|---|
| Rouge | « Suspendu » | `is_active = false` |
| Rouge | « Abonnement expiré » | statut `expired` (hors Airtel) |
| Orange | « Aucun fichier » | 0 fichier (hors Airtel) |
| Orange | « Sans abonnement » | aucun abonnement (hors Airtel) |
| Orange | « Abonnement : fin dans N jours » | statut `ending` |
| Orange | « N questions sans réponse » | au moins 5 questions sans réponse sur 30 jours |
| Vert | « En ordre » | sinon |

Affiché comme un badge (icône + texte) dans la colonne État de la liste des entreprises et dans « Entreprises les plus actives ». La liste peut se filtrer par couleur (Toutes, À surveiller, Bloquées). Airtel n'est jamais orange ou rouge pour l'abonnement ou les fichiers (il a son propre fonctionnement).

### 3. Installation guidée

- « Nouvelle entreprise » garde le petit formulaire actuel (nom, contact). « Créer le chat » ouvre `/plateforme/<slug>?installer=1&vue=fichiers`.
- En mode installation, une barre d'étapes numérotées s'affiche sous le titre : **1 Fichiers · 2 Apparence · 3 Gérant · 4 Abonnement · 5 Lien**. Chaque étape est cochée quand elle est faite (au moins un fichier ; logo ou contact ; un compte gérant ; un abonnement ; un client a écrit).
- Boutons sous la barre : « Étape précédente », « Passer », « Étape suivante » (l'étape suivante est mise en avant quand l'étape est faite). La dernière étape (Lien) affiche « Terminer », qui ramène à la Vue d'ensemble sans le mode installation.
- La liste « Mise en route » de la Vue d'ensemble reprend les mêmes cinq étapes ; tant qu'elle n'est pas complète, un bouton « Continuer l'installation » rouvre le parcours à la première étape non faite.
- Pour Airtel, pas de mode installation.

### 4. Journal

- Nouvel écran : les 200 dernières actions faites par des comptes de l'administration générale (`users.is_platform`) et par le système sur les entreprises, de la plus récente à la plus ancienne : date et heure, qui (nom, ou « Automatique »), action en français, entreprise (lien vers son réglage).
- Filtre par entreprise (liste déroulante), via `?vue=journal&entreprise=<slug>`.
- Actions aujourd'hui non tracées qui doivent l'être, pour que le journal soit utile : fichier ajouté, fichier retiré, logo changé, apparence changée, réponse apprise, question écartée, demande classée, rapport créé, rapport envoyé par e-mail, rapport marqué envoyé par WhatsApp. Les actions déjà tracées (création, suspension, reprise, abonnement, paiement, formule, rapports réglés, canaux, comptes d'entreprise, suspension automatique) gardent leur nom.
- Aucune donnée personnelle de client dans le journal (comme aujourd'hui) : seulement l'action, l'auteur, l'entreprise, et au plus un nom de fichier.

## Laissé à l'implémenteur

Noms des fonctions et composants, découpage en fichiers, libellés exacts des actions dans le journal, mise en page fine (en suivant les écrans existants de la console et de `/espace`).
