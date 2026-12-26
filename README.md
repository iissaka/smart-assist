# Smart Assist

Smart Assist donne à chaque entreprise son propre chat. Elle dépose un fichier (PDF, Word, Excel, CSV ou texte), et le chat répond à ses clients avec ce qu'il contient. S'il ne trouve pas, il le dit, donne le contact de l'entreprise et lui transmet la question.

Une même installation sert plusieurs entreprises. Chacune a son adresse `/c/nom`, son logo, sa couleur, ses fichiers et ses conversations, séparés des autres dans la base.

L'entreprise reçoit son chat (un lien et un QR code) et son propre espace, `/espace`, pour suivre son activité. Les réglages du chat (fichiers, apparence, abonnement, canaux) restent à l'administration générale, qui installe et règle le chat de chaque entreprise.

## Le chat d'une entreprise

1. L'entreprise demande son chat sur `/demande`. La demande arrive dans l'administration générale, sur `/plateforme`.
2. L'administration crée le chat, puis dépose les fichiers de l'entreprise. Redéposer un fichier du même nom le remplace.
3. Elle ajoute le logo : le chat prend sa couleur.
4. Elle remet le lien et le QR code à l'entreprise, qui les partage à ses clients.
5. Les questions restées sans réponse s'affichent dans les réglages du chat et dans l'espace de l'entreprise. Une réponse donnée une fois, d'un côté ou de l'autre, est retenue par le chat.
6. Dans l'onglet **Accès à l'espace**, l'administration crée le compte du gérant de l'entreprise. Le mot de passe s'affiche une seule fois.

Le format le plus sûr est un tableau à deux colonnes, « Question » et « Réponse » : un modèle se télécharge dans les réglages du chat.

### Le poste de pilotage

`/plateforme` s'ouvre sur un **tableau de bord** de toutes les entreprises :
- revenus du mois (paiements notés), entreprises actives, conversations des 30 derniers jours, abonnements à renouveler ;
- la courbe des conversations par jour ;
- « À faire » : demandes de chat, abonnements à renouveler, entreprises sans fichier, questions sans réponse, clients à rappeler ;
- les entreprises les plus actives et les dernières actions.

Dans la liste des **Entreprises**, chacune a un état écrit en toutes lettres :
- 🔴 « Suspendu » ou « Abonnement expiré » ;
- 🟠 « Aucun fichier », « Sans abonnement », « Abonnement : fin dans N jours » ou « N questions sans réponse » (5 ou plus sur 30 jours) ;
- 🟢 « En ordre ».

La liste se filtre : Toutes, À surveiller, Bloquées.

**Nouvelle entreprise** ouvre une installation guidée en cinq étapes : Fichiers, Apparence, Gérant, Abonnement, Lien. Chaque étape peut être passée. La Vue d'ensemble de l'entreprise propose « Continuer l'installation » tant qu'il en reste.

Le **Journal** liste les 200 dernières actions de l'administration générale et les actions automatiques (suspension après la fin d'un abonnement), avec un filtre par entreprise. Il ne contient aucune donnée de client.

Depuis `/plateforme`, l'administration peut aussi suspendre un chat : son adresse ne répond plus jusqu'à sa réactivation. Le chat Airtel ne se suspend pas.

### L'espace de l'entreprise

Le gérant et ses employés se connectent sur `/connexion` et arrivent sur `/espace`. Le menu suit celui de l'administration :

| Groupe | Page | Contenu |
|---|---|---|
| Activité | Tableau de bord | Conversations, questions, réponses trouvées et sans réponse (aujourd'hui, 7 ou 30 jours), courbe sur 30 jours, choses à faire, abonnement, questions les plus posées |
| | Conversations | Liste des conversations des clients, numéros et codes masqués. Chaque lecture est notée dans le journal |
| | Questions à traiter | Questions restées sans réponse : répondre (le chat s'en souviendra) ou écarter |
| | Demandes de rappel | Clients qui ont demandé à être rappelés, avec leur numéro. Marquer traitée ou rouvrir |
| Suivi | Rapports | Rapports reçus des 90 derniers jours |
| | Indicateurs | Chiffres par semaine sur 12 semaines |
| Équipe | Utilisateurs | Créer un compte, donner un nouveau mot de passe, désactiver (gérant seulement) |
| | Journal | Actions de l'équipe (gérant seulement) |

Deux rôles : **Gérant** (tout l'espace) et **Employé** (sans Utilisateurs ni Journal). Un compte d'entreprise ne peut pas ouvrir `/plateforme` ni `/agent`. Quand le chat est suspendu, l'espace se ferme aussi.

**Demande de rappel.** Quand le chat ne trouve pas la réponse, il propose au client d'être rappelé. Le client donne son nom et son numéro et coche son accord. La demande est effacée 30 jours plus tard. Le module Airtel n'a pas ce bouton : il oriente vers un point de service.

### Abonnements

L'onglet **Abonnements** de `/plateforme` montre les revenus du mois, les abonnements actifs, ceux qui finissent dans 7 jours ou moins, et ceux qui sont expirés. Les formules (Essai 14 jours, Mensuel, Annuel) se règlent sur la même page : leur prix est recopié dans chaque abonnement, le changer ne modifie pas les abonnements déjà pris.

Dans le réglage d'un chat, l'onglet **Abonnement** enregistre la formule prise et les paiements reçus (espèces, Airtel Money, autre mobile money, virement). Rien n'est encaissé par l'application : l'administration note un paiement reçu ailleurs. Un renouvellement commence le lendemain de la fin en cours. Sept jours après la fin, sans renouvellement, le chat est suspendu automatiquement ; il revient dès qu'un abonnement est enregistré.

### Rapports

L'onglet **Rapports** d'un chat règle l'envoi : aucun, chaque jour (rapport de la veille) ou chaque semaine (le lundi, pour la semaine passée), à partir de `REPORT_HOUR`. Il génère aussi un rapport à la demande, pour aujourd'hui ou les 7 derniers jours.

Un rapport compte les conversations, les questions, la part des questions avec réponse, et liste les questions les plus posées et celles restées sans réponse. Chacun a un lien privé `/rapport/…`, valable 90 jours, que l'entreprise ouvre sans compte. Il part :

- par **e-mail**, si un serveur SMTP est réglé (`SMTP_HOST`…) ;
- par **WhatsApp** : un clic ouvre WhatsApp avec le message prêt, l'administration l'envoie elle-même.

### Installer le chat ailleurs

L'onglet **Intégrer** d'un chat propose trois chemins :

- **Site web** : une ligne à coller avant `</body>`. Une bulle s'affiche en bas à droite et ouvre le chat de l'entreprise.
- **Telegram** : créer un bot avec @BotFather, coller son jeton. L'application a besoin d'une adresse publique en `https` (Codespaces ou hébergement).
- **WhatsApp** : il faut un compte WhatsApp Business de Meta (Cloud API). Coller l'identifiant du numéro, le jeton et la clé secrète de l'application, puis recopier dans Meta l'adresse et le jeton de vérification affichés.

Sur Telegram et WhatsApp, le chat répond avec les mêmes fichiers, en texte simple. Il ne lit que les messages écrits. Seuls les chats d'entreprise (moteur `standard`) s'y branchent, pas le module Airtel.

Limites actuelles : les réponses reprennent le texte des fichiers, elles ne sont pas rédigées librement sans modèle ouvert (`AI_MODEL_URL`). Les PDF scannés ne sont pas lus. Il n'y a pas de paiement en ligne. Telegram et WhatsApp ont été testés avec des serveurs simulés, pas encore avec un vrai bot ni un vrai compte Meta.

## Le module Airtel

L'entreprise `airtel` utilise en plus le module « visites », sur `/c/airtel`. Le client voit d'abord où il se trouve et le point Airtel le plus proche. Il explique son problème à un conseiller IA. S'il doit se déplacer, le conseiller prépare son dossier, l'oriente vers un point de service adapté et envoie le résumé au point que le client choisit. L'agent commence là où le conseiller s'est arrêté.

L'application démarre en **mode réel** : aucun faux dossier, des compteurs à zéro, et des points de service Airtel relevés dans OpenStreetMap, avec leur source. Un service absent de la source est signalé comme inconnu. Quand l'horaire manque, l'écran indique « Ferme en général à 20:00 », à corriger agence par agence dans Administration → Points de service.

**L'IA appartient au projet.** C'est un réseau de neurones écrit en TypeScript, entraîné et exécuté sur votre machine, sans fournisseur, sans clé et sans connexion. Son code, ses phrases d'apprentissage et ses poids sont dans `src/server/ai/brain`.

Ce projet est une idée portée en interne, construite avec des informations publiques. Aucun système d'Airtel n'est connecté : l'agent vérifie dans ses propres outils. Avant une ouverture aux clients, complétez la liste des agences et faites valider les fiches du conseiller.

## Mettre en ligne (gratuit)

Render héberge l'application, Supabase garde les données. Les deux ont une formule gratuite et se créent avec un compte GitHub. Il faut un compte de chaque côté : comptez une vingtaine de minutes.

**1. La base, sur Supabase**

1. Sur [supabase.com](https://supabase.com), créez un projet (région : Europe, Francfort). Notez son mot de passe.
2. Bouton **Connect** → **Session pooler** : copiez l'adresse `postgresql://…` et remplacez `[YOUR-PASSWORD]` par le mot de passe.
3. **Database → Settings → SSL Configuration → Download certificate** : gardez ce fichier.

**2. L'application, sur Render**

1. Sur [render.com](https://render.com), **New → Blueprint**, puis choisissez le dépôt `smart-assist`. Render lit `render.yaml`.
2. Remplissez les quatre valeurs demandées :
   - `DATABASE_URL` : l'adresse de l'étape 1.2 ;
   - `DATABASE_SSL_CA` : tout le contenu du certificat de l'étape 1.3 ;
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD` : le compte d'administration (12 caractères au moins pour le mot de passe).
3. **Apply**. La première mise en ligne prend 5 à 10 minutes. L'adresse `https://smart-assist-….onrender.com` s'affiche en haut de la page du service.

Ensuite, chaque envoi sur la branche `main` du dépôt est mis en ligne tout seul, une fois les contrôles GitHub passés (`.github/workflows/verifier.yml`).

**Limites de la formule gratuite**

- Sans visite pendant 15 minutes, Render met le serveur en veille. La visite suivante attend environ une minute.
- La minuterie (rapports, abonnements expirés, demandes de rappel effacées) ne tourne que si le serveur est éveillé. Pour les rapports à l'heure, réglez `CRON_SECRET` sur Render et faites appeler `POST /api/maintenance` par un service de tâches planifiées.
- Supabase met en pause un projet gratuit resté sans activité une semaine. Il se relance depuis son tableau de bord.
- Le serveur a 512 Mo de mémoire. Avec la base embarquée, l'application monte à environ 660 Mo à la première installation, puis reste vers 320 Mo (mesuré sur Windows) : sur Render, gardez la base sur Supabase. Avec une base externe, la mémoire maximale du serveur s'affiche dans les contrôles GitHub (dernière étape).
- L'API publique de Supabase n'a aucun droit sur les tables (migration `20261226000009_supabase.sql`). L'application n'utilise pas la clé `anon`.

## Voir l'application en ligne

[![Ouvrir dans GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/iissaka/smart-assist?quickstart=1)

Le bouton lance l'application sur un serveur de GitHub, avec le compte GitHub de la personne qui clique. La première ouverture prend quelques minutes (installation et compilation). L'adresse publique, en `https://…-3000.app.github.dev`, s'affiche dans le terminal avec les accès de l'administration. Elle reste valable tant que le Codespace est allumé : GitHub l'arrête après 30 minutes sans activité.

## Installer et lancer

Prérequis : Node.js 22 ou plus récent. Ni Docker, ni base de données, ni clé d'API ne sont nécessaires.

```bash
npm install
npm run dev
```

Ouvrez ensuite http://localhost:3000. La base est créée et remplie au premier appel, dans `.data/`.

| Adresse | Contenu |
|---|---|
| `/` | Présentation de la plateforme |
| `/demande` | Une entreprise demande son chat |
| `/plateforme` | Administration générale : entreprises, abonnements, demandes, suspension |
| `/plateforme/nom` | Réglage d'un chat : fichiers, questions, apparence, lien, intégration, rapports, abonnement |
| `/rapport/…` | Rapport d'une entreprise, par lien privé |
| `/c/airtel` | Chat Airtel (français et haoussa) |
| `/idee` | L'idée en une page, à imprimer ou enregistrer en PDF |
| `/connexion` | Connexion de l'administration et des agences |
| `/demo` | Scénario guidé, en mode démonstration seulement |

Pour une présentation, préférez la version de production, plus rapide : `npm run build`, puis `npm start`.

**Sur un téléphone.** Les navigateurs n'autorisent la localisation qu'en HTTPS. Lancez `npm run mobile` au lieu de `npm start` : l'application démarre avec un relais HTTPS local (port 3443) et affiche l'adresse à ouvrir sur un téléphone du même Wi-Fi. Le certificat est créé sur l'ordinateur (OpenSSL de Git pour Windows) : le téléphone l'annonce comme inconnu la première fois. Réservé à un réseau local de confiance.

## Premiers accès

Au premier démarrage, deux comptes sont créés avec un mot de passe tiré au hasard : l'administration et le guichet de Katako. Ils sont écrits dans `.data/reel-acces.txt`. Le compte d'administration ouvre `/plateforme`. Pour choisir ceux de l'administration, définissez `ADMIN_EMAIL` et `ADMIN_PASSWORD` avant ce démarrage. Les autres comptes se créent dans Administration → Paramètres → Utilisateurs.

## Mode démonstration (facultatif)

`DEMO_MODE=true` ouvre une base séparée, `.data/pg`, remplie de dossiers et de points fictifs signalés comme tels. Mot de passe commun : `Demo-Assist-2026`. La page de connexion permet aussi d'entrer en un clic.

| Compte | Rôle | Accès |
|---|---|---|
| `agent.plateau@demo.local` | Agent | Dossiers de l'Agence Démo Plateau |
| `agent2.plateau@demo.local` | Agent | Même agence. Consulte et annote les dossiers d'un collègue, sans les traiter |
| `superviseur.plateau@demo.local` | Superviseur | Reprend un dossier en cours, lit le journal de son agence |
| `agent.marche@demo.local` | Agent | Agence Démo Grand Marché uniquement |
| `agent.yantala@demo.local` | Agent | Point agréé Démo Yantala uniquement |
| `admin@demo.local` | Administration | Toutes les entreprises et leur chat, tous les dossiers en lecture seule, points, documents, journal et indicateurs globaux |

Ces comptes n'existent qu'en mode démonstration. Ne publiez pas cette version sur Internet : le mot de passe est public.

## Commandes

| Commande | Effet |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run build`, `npm start` | Version de production |
| `npm test` | Tests unitaires et d'intégration, sur une base en mémoire |
| `npm run mobile` | Version de production, plus un relais HTTPS pour téléphone |
| `npm run test:e2e` | Parcours entreprise, réel puis démonstration dans Chrome ou Edge, sur une base jetable. Lancer `npm run build` avant |
| `npm run ai:train` | Réentraîne l'IA après un changement des phrases de `src/server/ai/brain/corpus.ts`. Environ 20 secondes |
| `npm run typecheck`, `npm run lint` | Contrôles statiques |
| `npm run db:migrate` | Applique les migrations |
| `npm run db:reset` | Remet la démonstration à zéro. Arrêter le serveur avant |
| `npm run db:create-admin` | Ajoute un administrateur en ligne de commande |

La réinitialisation est aussi disponible dans Administration → Paramètres, sans arrêter le serveur.

## Variables d'environnement

Aucune n'est obligatoire avec la base embarquée. Pour en modifier une, copiez `.env.example` en `.env.local`.

| Variable | Rôle | Par défaut |
|---|---|---|
| `DEMO_MODE` | Données fictives et comptes de démonstration, dans une base séparée | `false` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Premier compte d'administration | créé et écrit dans `.data/reel-acces.txt` |
| `APP_SECRET` | Dérive les QR codes. Obligatoire avec une base distante, 32 caractères au moins | généré dans `.data/` |
| `APP_URL` | Adresse inscrite dans les QR codes | `RENDER_EXTERNAL_URL` sur Render, sinon déduite de la requête |
| `DATABASE_URL`, `DATABASE_SSL` | PostgreSQL ou Supabase | base embarquée, `true` |
| `DATABASE_SSL_CA` | Certificat de l'autorité qui signe celui de la base (obligatoire avec Supabase) | autorités connues de Node |
| `PGLITE_DIR` | Dossier de la base embarquée | `.data/reel` |
| `AI_MODEL_URL`, `AI_MODEL_NAME`, `AI_MODEL_KEY` | Modèle de rédaction ouvert, sur votre propre serveur (facultatif) | vide, `qwen3`, vide |
| `MAP_TILES_URL`, `MAP_CACHE_DIR` | Fond de carte et dossier où ses images sont gardées | OpenStreetMap, `.data/carte` |
| `NEXT_PUBLIC_DIRECTIONS_PROVIDER` | Lien d'itinéraire : `osm` ou `google` | `osm` |
| `CASE_EXPIRY_DAYS`, `CASE_RETENTION_DAYS`, `CONVERSATION_RETENTION_DAYS` | Durées de conservation | 7, 30, 30 |
| `TRUST_PROXY` | Lire l'adresse du client dans `x-forwarded-for` | `false` |
| `CRON_SECRET` | Active `POST /api/maintenance` pour une purge planifiée | vide, route désactivée |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Envoi des rapports par e-mail | vide (pas d'e-mail), `587` |
| `REPORT_HOUR` | Heure de Niamey à partir de laquelle les rapports sont préparés | `8` |
| `SCHEDULER` | `off` coupe la minuterie : rapports automatiques et suspension des abonnements expirés | active |
| `TELEGRAM_API_URL`, `WHATSAPP_API_URL` | Adresses des API, à changer seulement pour des tests | API officielles |

### Améliorer l'IA

Administration → IA et apprentissage montre les phrases mal comprises. Indiquez leur vrai sens, puis lancez l'entraînement. Le nouveau modèle n'est gardé que s'il reste bon sur les phrases de contrôle.

Le réseau comprend la demande, et les réponses reprennent les fiches validées. Pour des réponses rédigées librement, installez un modèle ouvert sur un serveur de l'entreprise (Ollama, vLLM ou autre serveur compatible) et indiquez son adresse dans `AI_MODEL_URL`. En cas d'erreur ou de réponse interdite, les fiches reprennent le relais. Ce branchement a été testé avec un serveur simulé, pas encore avec un vrai modèle.

### Utiliser Supabase

1. Créez un projet. Copiez l'adresse du **Session pooler** dans `DATABASE_URL`, et le contenu de son certificat (Database → Settings → SSL Configuration) dans `DATABASE_SSL_CA`.
2. Définissez `APP_SECRET`, `ADMIN_EMAIL` et `ADMIN_PASSWORD`.
3. Lancez `npm run db:migrate`, ou démarrez le serveur : les tables, les points publics et le compte d'administration sont créés.

Le parcours complet est testé sur PostgreSQL 17 avec pgvector, à chaque envoi sur GitHub. Il n'a pas encore été essayé sur un vrai projet Supabase.

## En cas de problème

- **« An Application Control policy has blocked this file »** : Windows bloque le compilateur natif de Next.js. L'application utilise alors la version WebAssembly, préparée à l'installation. L'avertissement est sans conséquence.
- **La base embarquée ne s'ouvre pas** : un seul processus peut l'utiliser à la fois. Arrêtez l'autre serveur.
- **Le QR code ne s'ouvre pas depuis un téléphone** : il contient l'adresse du serveur. Ouvrez l'application avec l'adresse réseau de l'ordinateur, ou définissez `APP_URL`.
- **La caméra ne démarre pas** : les navigateurs l'exigent en HTTPS ou sur `localhost`. Importez l'image du QR code, ou saisissez la référence.

## Documentation

- [Architecture](docs/ARCHITECTURE.md) : modules, données, recherche documentaire, définition des indicateurs
- [Sécurité](docs/SECURITE.md) : contrôles en place, risques restants
- [Démonstration](docs/DEMO.md) : déroulé d'une présentation
