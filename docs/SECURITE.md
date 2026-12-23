# Sécurité et données personnelles

Ce document décrit l'état actuel de l'application. Il ne remplace ni un audit, ni un avis juridique.

## Contrôles en place

| Risque | Contrôle |
|---|---|
| Le client écrit son PIN, un OTP ou un mot de passe | Masqué avant tout enregistrement, journal ou envoi à un modèle. La phrase n'est pas citée à l'agent |
| Le conseiller prétend avoir vérifié une ligne ou demande un secret | Chaque réponse du modèle est contrôlée. En cas d'écart, le moteur local répond à sa place |
| Un document contient des instructions cachées | Signalé à l'import. Sa validation est refusée par l'application et par la base |
| Un agent consulte les dossiers d'une autre agence | Règles d'accès par ligne. La tentative par référence ou QR code est journalisée |
| L'administration abuse de son accès | Elle lit tous les dossiers, sans pouvoir les traiter. Chaque consultation est journalisée, et la page « Vos données » en informe le client |
| Le client accède au dossier de l'agence | Impossible. Il ne reçoit qu'un accusé : référence, QR code et point de service |
| Des données partent sans accord | Aucun dossier n'est créé avant que le client choisisse un point. Le conseiller le prévient que ce choix envoie sa demande. L'historique de la conversation n'est pas transmis. À faire valider : un choix peut ne pas suffire comme consentement selon les règles applicables |
| Le client change d'avis | Le retrait coupe l'accès de l'agence et efface le contenu transmis |
| Le QR code est photographié | Il ne contient qu'un jeton opaque. Sans session d'agent du bon point, il n'ouvre rien |
| Quelqu'un devine un code ou un mot de passe | Limites de tentatives, compte bloqué 15 minutes après cinq échecs, mots de passe hachés avec scrypt |
| Une session d'agent est volée | Cookie `httpOnly`, jeton haché en base, expiration après huit heures |
| Un autre site envoie des requêtes | Contrôle de l'origine et cookies `SameSite` |

Aucune opération de compte, d'argent, de KYC ou de restriction de ligne n'existe dans le code.

## Conservation

- Un dossier sans visite expire après 7 jours.
- Son contenu est effacé 30 jours après la clôture, une conversation après 30 jours d'inactivité.
- La purge se lance depuis Administration, ou par une tâche planifiée sur `POST /api/maintenance`. **Elle ne se lance pas toute seule.**
- Le journal d'audit ne contient aucune donnée personnelle de client. Sa durée de conservation reste à définir.

## Risques restants

- **Demandes de chat** : `/demande` est public, limité à 5 envois par heure et par adresse, et à 500 demandes en attente. Une demande contient un nom et un contact : seule l'administration générale les voit. Rien ne vérifie que la personne représente l'entreprise : à confirmer par téléphone avant d'installer le chat.
- **Comptes d'administration générale** : ils règlent toutes les entreprises. Les réserver à peu de personnes.
- **Fichiers des entreprises** : le chat répond avec leur contenu à toute personne qui a le lien. Une entreprise ne doit déposer que des informations publiques.

À traiter avant un pilote :

1. **Script en ligne autorisé** : la politique CSP accepte `unsafe-inline`, nécessaire à Next.js sans nonce. Passer à un nonce.
2. **Pas de double authentification** ni de connexion à l'annuaire de l'entreprise pour les agents.
3. **Masquage par règles** : un nom, une adresse ou un code écrit en toutes lettres n'est pas détecté.
4. **Détection d'injection par règles** : elle aide le relecteur, elle ne le remplace pas.
5. **Aucun chiffrement applicatif** des dossiers. Il dépend de l'hébergement.
6. **Le compte technique de la base est propriétaire des tables**. Prévoir un compte plus restreint.
7. **Comptes agents** : l'administration les crée et les désactive, mais un agent ne peut pas encore changer lui-même son mot de passe.
8. **Aucun test d'intrusion** n'a été réalisé.

L'IA du projet tourne sur le serveur : aucun message ne le quitte. Si un modèle ouvert est branché avec `AI_MODEL_URL`, les messages masqués sont envoyés à cette adresse : gardez-la dans le réseau de l'entreprise.

Les demandes mal comprises apparaissent dans IA et apprentissage, numéros et codes masqués, sans lien avec le client. Un nom écrit dans une phrase peut y rester : relisez avant de la retenir.

## Localisation et relais HTTPS

- La position est demandée à l'ouverture et n'est lue qu'avec l'accord donné par le client dans son navigateur. Elle est envoyée au serveur pour nommer le quartier et trouver les points proches, sans être enregistrée. Seul le nom du quartier l'est.
- `npm run mobile` ouvre un relais HTTPS local avec un certificat auto-signé et active `TRUST_PROXY`. C'est un outil pour un réseau local de confiance, pas une configuration de production.
- Les images de carte passent par le serveur, qui les garde 30 jours. L'appareil du client ne contacte pas OpenStreetMap. Le serveur en télécharge au plus 1 500 nouvelles par jour. Pour un usage à grande échelle, prévoir un fournisseur de cartes sous contrat.
