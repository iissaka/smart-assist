# Abonnements, rapports et intégrations du chat — conception

Date : 23 décembre 2026. Validé dans la conversation (« Les deux, e-mail et WhatsApp, vas-y lance »).

## Pourquoi

Smart Assist est un SaaS. Le super admin (administration générale, `/plateforme`) contrôle tout : il crée le chat de chaque entreprise, enregistre l'abonnement qu'elle a pris, suit son activité et lui envoie un rapport chaque jour ou chaque semaine. L'entreprise ne reçoit que son lien unique (et le QR code), qu'elle utilise ou partage à ses clients, et désormais le chat sur son site web et sur une messagerie.

## Objectifs

1. **Abonnements** gérés par le super admin : formules (nom, prix FCFA, durée), abonnement de chaque entreprise, paiements notés à la main, statuts, alerte avant échéance, suspension automatique après expiration.
2. **Tableau de bord** des abonnements : revenus du mois, actifs, à renouveler, expirés.
3. **Rapports** par entreprise, quotidiens ou hebdomadaires, avec un lien privé lisible sans compte, envoyés par e-mail (automatique) et par WhatsApp (message prêt, un clic).
4. **Intégrations du chat** : site web (bouton flottant à coller), Telegram (le plus simple), WhatsApp (connecteur prêt, activé avec un compte Meta).

## Non-objectifs

- Pas de paiement en ligne (Airtel Money, carte) : il faudrait une intégration autorisée. Les paiements sont saisis à la main.
- Pas d'envoi automatique des rapports par WhatsApp : l'API de Meta n'autorise que des modèles de messages approuvés. Le super admin envoie le message préparé.
- Pas de Messenger ni d'Instagram (revue d'application Meta obligatoire).
- Les messageries (Telegram, WhatsApp) ne servent que le moteur `standard` ; le parcours Airtel (localisation, boutons, dossiers) reste sur le web.

## Anti-objectifs (échec même si « ça marche »)

- Prétendre qu'un paiement, un envoi ou une connexion a eu lieu alors que ce n'est pas le cas. Chaque état affiché est réel : « e-mail non configuré », « en attente de vérification Meta », etc.
- Un secret (jeton de bot, clé Meta) visible dans le navigateur, une URL ou un rapport.
- Un lien de rapport devinable, ou un rapport qui montre les conversations d'un client.
- Suspendre une entreprise qui n'a jamais eu d'abonnement, ou le chat Airtel.

## Approches envisagées

- **Envoi des e-mails** : (a) SMTP avec `nodemailer`, n'importe quel fournisseur (Gmail, Outlook, hébergeur) — retenu, aucun compte tiers imposé ; (b) API d'un service (Brevo, Resend) — clé et compte de plus ; (c) lien `mailto:` seul — pas automatique.
- **Planification** : (a) minuterie dans le processus serveur, toutes les 10 minutes — retenu, rien à installer ; (b) tâche externe sur `POST /api/maintenance` — gardée en plus pour un hébergement sans processus permanent.
- **Réseau le plus facile** : Telegram (jeton de @BotFather, gratuit, sans validation) — retenu en premier ; WhatsApp Cloud API — connecteur complet mais activable seulement avec un compte Meta Business, testé contre un serveur simulé ; Messenger — écarté.
- **Site web** : (a) script qui ajoute un bouton et ouvre le chat dans un cadre — retenu, une ligne à coller ; (b) simple lien — déjà disponible.

## Conception

### Données (migration `20261224000007_saas.sql`)

- `plans` : nom, prix (FCFA, vide = « à fixer »), durée en jours, essai oui/non, actif, ordre. Formules par défaut : Essai 14 jours (gratuit), Mensuel 30 jours, Annuel 365 jours, prix à fixer.
- `subscriptions` : entreprise, formule (nom et prix recopiés), début, fin, note, créé par, date.
- `payments` : entreprise, abonnement, montant, moyen (`especes`, `airtel_money`, `mobile_money`, `virement`, `autre`), référence, date de paiement, créé par.
- `companies` gagne : `suspended_by` (`manual` | `subscription`), `report_frequency` (`none` | `daily` | `weekly`), `report_email`, `report_phone`.
- `company_reports` : entreprise, type (`daily` | `weekly` | `manual`), début et fin de période, données figées (JSON), date d'envoi par e-mail, erreur d'envoi, date d'envoi WhatsApp.
- `company_channels` : entreprise, type (`telegram` | `whatsapp`), champs publics (nom du bot, identifiant du numéro), secrets chiffrés (AES-256-GCM, clé dérivée de `APP_SECRET`), statut, date.
- Toutes ces tables : serveur seulement (RLS activée sans règle pour le rôle applicatif), après contrôle `platformOnly`.

### Statut d'un abonnement (calculé)

Sans abonnement → « Sans abonnement ». Sinon, d'après le dernier : avant la fin → « Essai » ou « Actif » ; 7 jours ou moins avant la fin → « Expire bientôt » ; après la fin → « Expiré ». Sept jours après la fin, la tâche planifiée suspend le chat (`suspended_by = 'subscription'`). Un renouvellement (nouvel abonnement qui commence le lendemain de la fin, ou aujourd'hui si déjà expiré) réactive un chat suspendu pour ce motif, pas un chat suspendu à la main. Airtel n'est jamais suspendu.

### Rapports

- Contenu : conversations, questions posées, part des réponses trouvées, questions sans réponse (texte), cinq questions les plus fréquentes, comparaison avec la période précédente. Hors essais de l'administration. Aucun nom ni contenu de conversation d'un client autre que le texte des questions, déjà masqué à l'écriture (codes, numéros).
- Lien privé `/rapport/<jeton>` : jeton = HMAC(`APP_SECRET`, id) recalculé, jamais stocké ; page sans compte, non indexée, imprimable en PDF ; valable 90 jours.
- Tâche planifiée (fuseau `Africa/Niamey`, à partir de 8 h) : quotidien = la veille ; hebdomadaire = le lundi, la semaine précédente. Un rapport par période. Envoi par e-mail si SMTP configuré et adresse renseignée ; sinon le rapport attend dans l'historique.
- Bouton « Générer maintenant » (aujourd'hui ou 7 derniers jours). Bouton « WhatsApp » : ouvre `wa.me/<numéro>?text=<message + lien>` et note l'envoi. Bouton « E-mail » : renvoie par SMTP, ou ouvre `mailto:` sans SMTP.
- Variables : `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `TIMEZONE`, `REPORT_HOUR`.

### Intégrations

- **Site web** : `<script src="https://…/c/<slug>/widget.js" async></script>`. Bouton rond à la couleur et au visage de l'entreprise ; ouvre le chat (`/c/<slug>?integre=1`) dans un cadre 400×640, plein écran sur téléphone. Seule cette adresse accepte d'être affichée dans un autre site (`frame-ancestors *`). Le cookie anonyme du client passe en `SameSite=None; Secure; Partitioned` en HTTPS pour fonctionner dans le cadre.
- **Telegram** : le super admin colle le jeton du bot ; le serveur vérifie (`getMe`), enregistre le webhook `/api/canaux/telegram/<id>` avec un secret, affiche le lien `t.me/<bot>`. Exige une adresse HTTPS publique (Codespaces convient) ; sinon le message le dit.
- **WhatsApp** : identifiant du numéro, jeton d'accès, clé secrète de l'application Meta, numéro affiché. Le serveur affiche l'adresse du webhook et le jeton de vérification à coller chez Meta ; statut « en attente » jusqu'à la vérification de Meta, puis « connecté ». Signature `X-Hub-Signature-256` contrôlée à chaque message.
- Une conversation par discussion Telegram ou WhatsApp, identifiée par une empreinte (HMAC) de l'identifiant de discussion ; nouvelle conversation après 24 h d'inactivité ou sur `/start`. Limite d'envoi par discussion. Les réponses sont en texte simple.
- Adresses des API configurables (`TELEGRAM_API_URL`, `WHATSAPP_API_URL`) pour les tests contre un serveur simulé.

### Console du super admin

- `/plateforme` : nouvel onglet « Abonnements » (4 chiffres clés, tableau des entreprises avec formule, statut, fin, dernier paiement ; carte « Formules » modifiable). Colonne « Abonnement » dans la liste des entreprises.
- `/plateforme/<slug>` : nouveaux onglets « Abonnement » (statut, souscrire ou renouveler, noter un paiement, historique), « Rapports » (rythme, destinataires, générer, historique avec liens, e-mail, WhatsApp) et « Intégrer » (code site web, Telegram, WhatsApp).

## Laissé au constructeur

Mise en page exacte des écrans (Bootstrap, dans le style de la console actuelle), libellés précis, découpage des fichiers.
