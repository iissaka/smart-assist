# Smart Assist

Smart Assist donne à chaque entreprise son propre chat. Elle dépose un fichier (PDF, Word, Excel, CSV ou texte), et le chat répond à ses clients avec ce qu'il contient. S'il ne trouve pas, il le dit, donne le contact de l'entreprise et lui transmet la question.

Une même installation sert plusieurs entreprises. Chacune a son adresse `/c/nom`, son logo, sa couleur, ses fichiers et ses conversations, séparés des autres dans la base.

L'entreprise reçoit seulement son chat : un lien et un QR code. Elle n'a pas d'accès aux réglages. L'administration générale installe et règle le chat de chaque entreprise.

## Le chat d'une entreprise

1. L'entreprise demande son chat sur `/demande`. La demande arrive dans l'administration générale, sur `/plateforme`.
2. L'administration crée le chat, puis dépose les fichiers de l'entreprise. Redéposer un fichier du même nom le remplace.
3. Elle ajoute le logo : le chat prend sa couleur.
4. Elle remet le lien et le QR code à l'entreprise, qui les partage à ses clients.
5. Les questions restées sans réponse s'affichent dans les réglages du chat. L'administration y répond une fois, le chat s'en souvient.

Le format le plus sûr est un tableau à deux colonnes, « Question » et « Réponse » : un modèle se télécharge dans les réglages du chat.

Depuis `/plateforme`, l'administration peut aussi suspendre un chat : son adresse ne répond plus jusqu'à sa réactivation. Le chat Airtel ne se suspend pas.

Limites actuelles : les réponses reprennent le texte des fichiers, elles ne sont pas rédigées librement sans modèle ouvert (`AI_MODEL_URL`). Les PDF scannés ne sont pas lus. Il n'y a ni abonnement, ni paiement, ni module à intégrer au site web d'une entreprise.

## Le module Airtel

L'entreprise `airtel` utilise en plus le module « visites », sur `/c/airtel`. Le client voit d'abord où il se trouve et le point Airtel le plus proche. Il explique son problème à un conseiller IA. S'il doit se déplacer, le conseiller prépare son dossier, l'oriente vers un point de service adapté et envoie le résumé au point que le client choisit. L'agent commence là où le conseiller s'est arrêté.

L'application démarre en **mode réel** : aucun faux dossier, des compteurs à zéro, et des points de service Airtel relevés dans OpenStreetMap, avec leur source. Un service absent de la source est signalé comme inconnu. Quand l'horaire manque, l'écran indique « Ferme en général à 20:00 », à corriger agence par agence dans Administration → Points de service.

**L'IA appartient au projet.** C'est un réseau de neurones écrit en TypeScript, entraîné et exécuté sur votre machine, sans fournisseur, sans clé et sans connexion. Son code, ses phrases d'apprentissage et ses poids sont dans `src/server/ai/brain`.

Ce projet est une idée portée en interne, construite avec des informations publiques. Aucun système d'Airtel n'est connecté : l'agent vérifie dans ses propres outils. Avant une ouverture aux clients, complétez la liste des agences et faites valider les fiches du conseiller.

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
| `/plateforme` | Administration générale : entreprises, demandes, suspension |
| `/plateforme/nom` | Réglage d'un chat : fichiers, questions, apparence, lien |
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
| `APP_URL` | Adresse inscrite dans les QR codes | déduite de la requête |
| `DATABASE_URL`, `DATABASE_SSL` | PostgreSQL ou Supabase | base embarquée, `true` |
| `PGLITE_DIR` | Dossier de la base embarquée | `.data/reel` |
| `AI_MODEL_URL`, `AI_MODEL_NAME`, `AI_MODEL_KEY` | Modèle de rédaction ouvert, sur votre propre serveur (facultatif) | vide, `qwen3`, vide |
| `MAP_TILES_URL`, `MAP_CACHE_DIR` | Fond de carte et dossier où ses images sont gardées | OpenStreetMap, `.data/carte` |
| `NEXT_PUBLIC_DIRECTIONS_PROVIDER` | Lien d'itinéraire : `osm` ou `google` | `osm` |
| `CASE_EXPIRY_DAYS`, `CASE_RETENTION_DAYS`, `CONVERSATION_RETENTION_DAYS` | Durées de conservation | 7, 30, 30 |
| `TRUST_PROXY` | Lire l'adresse du client dans `x-forwarded-for` | `false` |
| `CRON_SECRET` | Active `POST /api/maintenance` pour une purge planifiée | vide, route désactivée |

### Améliorer l'IA

Administration → IA et apprentissage montre les phrases mal comprises. Indiquez leur vrai sens, puis lancez l'entraînement. Le nouveau modèle n'est gardé que s'il reste bon sur les phrases de contrôle.

Le réseau comprend la demande, et les réponses reprennent les fiches validées. Pour des réponses rédigées librement, installez un modèle ouvert sur un serveur de l'entreprise (Ollama, vLLM ou autre serveur compatible) et indiquez son adresse dans `AI_MODEL_URL`. En cas d'erreur ou de réponse interdite, les fiches reprennent le relais. Ce branchement a été testé avec un serveur simulé, pas encore avec un vrai modèle.

### Utiliser Supabase

1. Créez un projet et copiez sa chaîne de connexion directe dans `DATABASE_URL`.
2. Définissez `APP_SECRET`, `ADMIN_EMAIL` et `ADMIN_PASSWORD`.
3. Lancez `npm run db:migrate` : les tables, les points publics et le compte d'administration sont créés.

Ce chemin n'a pas encore été essayé sur un vrai projet Supabase.

## En cas de problème

- **« An Application Control policy has blocked this file »** : Windows bloque le compilateur natif de Next.js. L'application utilise alors la version WebAssembly, préparée à l'installation. L'avertissement est sans conséquence.
- **La base embarquée ne s'ouvre pas** : un seul processus peut l'utiliser à la fois. Arrêtez l'autre serveur.
- **Le QR code ne s'ouvre pas depuis un téléphone** : il contient l'adresse du serveur. Ouvrez l'application avec l'adresse réseau de l'ordinateur, ou définissez `APP_URL`.
- **La caméra ne démarre pas** : les navigateurs l'exigent en HTTPS ou sur `localhost`. Importez l'image du QR code, ou saisissez la référence.

## Documentation

- [Architecture](docs/ARCHITECTURE.md) : modules, données, recherche documentaire, définition des indicateurs
- [Sécurité](docs/SECURITE.md) : contrôles en place, risques restants
- [Démonstration](docs/DEMO.md) : déroulé d'une présentation
