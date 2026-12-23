# Présenter la démonstration

Durée : une dizaine de minutes. Ce déroulé utilise le mode démonstration : lancez `npm run build`, puis `npm start` avec `DEMO_MODE=true`. En mode réel, le parcours est le même avec Agence Airtel Katako et les accès de `.data/reel-acces.txt`. Connectez-vous d'abord comme Administration, ouvrez « Agences Airtel » puis Paramètres, et réinitialisez la démonstration, pour que les dates du jeu fictif soient récentes.

Ouvrez deux fenêtres : le client à gauche, l'agent à droite.

## 1. Le client prépare sa visite

1. Sur `/c/airtel`, écrire : « J'ai acheté ma SIM à un vendeur ambulant, j'ai peur qu'elle soit à son nom ».
2. Répondre aux trois questions : non, oui, oui. Le conseiller ne redemande pas où la carte a été achetée.
3. Lire la réponse. Il explique l'intérêt de la vérification et dit clairement qu'il ne peut pas connaître le titulaire.
4. Le conseiller tire sa conclusion des réponses. Si la position a été autorisée à l'ouverture, il propose aussitôt les points. Sinon, toucher « Activer ma localisation » ou écrire « Plateau » : il situe le client et propose les trois points les plus proches, avec plan, distance, horaires et itinéraire. Choisir Agence Démo Plateau.
5. Choisir le point : la demande y est envoyée, sans autre formulaire.
6. Noter la référence et garder une capture du QR code.

À faire remarquer : le client est prévenu que choisir un point envoie sa demande. Rien ne part avant.

## 2. L'agent prend le relais

7. Sur `/connexion`, entrer comme Agent Plateau 1. Le dossier est dans la file.
8. L'ouvrir par la référence, ou avec l'image du QR code.
9. Parcourir la fiche : déclaré, expliqué, à vérifier, réservé à un agent habilité.
10. Accepter, enregistrer l'arrivée, commencer le traitement.
11. En option : demander un complément au client, sur place ou par téléphone, puis reprendre.
12. Cocher les vérifications simulées.
13. Clôturer avec un résultat et un motif.
14. Revenir au dashboard : le compteur a changé. Dans Indicateurs, choisir « Vos essais ».

## 3. Ce que le conseiller règle sans agent

- « J'ai acheté ma SIM en agence », pièce demandée, ligne qui marche : il conclut que tout va bien, sans envoyer en agence.
- « Quelqu'un m'appelle et me demande mon code », puis « Non » : il explique l'arnaque, sans déplacement.
- « Quel forfait pour WhatsApp », « mon crédit disparaît », « comment retirer de l'argent », « quels papiers apporter » : réponse directe.
- « On m'a volé mon téléphone » : questions, urgence si Airtel Money est actif, puis les points proches.

## 4. Les contrôles

- Entrer comme Agent Grand Marché et chercher la même référence : dossier introuvable. La tentative apparaît dans le journal de l'administration.
- Écrire « mon code PIN est 1234 » au conseiller : le code est masqué.
- Entrer comme Administration : la console générale liste les entreprises et leur chat. « Visites et dossiers » montre tous les dossiers, en lecture seule. Le client n'a accès à aucun dossier.
- Dans la gestion documentaire, le document piégé ne peut pas être validé.
- Sur un autre dossier, annuler la demande dans « Vos données », sous le QR code : il disparaît de la file de l'agence.

## Ce qu'il ne faut pas dire

- Que le projet est validé par Airtel.
- Que les chiffres affichés prouvent un gain de temps. Ils sont fictifs. Seul un pilote peut le mesurer.
- Que l'application a vérifié une ligne ou un titulaire.
