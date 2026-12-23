# Espace entreprise — conception

## Pourquoi

Airtel a un espace complet : menu, tableau de bord, dossiers, indicateurs, journal, comptes. Le propriétaire de la plateforme veut le même niveau pour chaque entreprise cliente : un espace à elle, bien structuré, où son équipe suit l'activité de son chat. Il garde la main sur ce qui fait le produit : création du chat, fichiers, apparence, abonnement, canaux.

## Approches

- **A (choisie)** : l'entreprise a son propre espace et ses comptes (gérant, employés). Plus de valeur à vendre, des comptes à gérer.
- B : espace détaillé visible par l'administration générale seule. Plus simple, l'entreprise ne voit rien en direct.

## Ce qui est décidé

Adresse `/espace`, même style que la console (Bootstrap, couleur de l'entreprise). Menu :

| Groupe | Page | Contenu |
|---|---|---|
| Activité | Tableau de bord `/espace` | Chiffres du jour, 7 et 30 jours ; conversations par jour ; questions les plus posées ; état de l'abonnement (lecture) |
| | Conversations `/espace/conversations` | Liste, puis lecture d'une conversation (messages déjà masqués) |
| | Questions à traiter `/espace/questions` | Questions sans réponse : répondre (le chat retient) ou écarter |
| | Demandes de rappel `/espace/demandes` | Clients qui ont laissé nom et numéro depuis le chat ; marquer « traitée » |
| Suivi | Rapports `/espace/rapports` | Rapports reçus, avec leur lien |
| | Indicateurs `/espace/indicateurs` | 12 dernières semaines : conversations, questions, part des réponses |
| Équipe | Utilisateurs `/espace/equipe` | Gérant seulement : créer, réinitialiser, désactiver |
| | Journal `/espace/journal` | Gérant seulement : actions des comptes de l'entreprise |

Règles :
- Rôles : `owner` (gérant : tout), `member` (employé : lecture, réponses aux questions, demandes de rappel).
- L'administration générale crée le premier gérant depuis le réglage du chat (onglet « Accès »), et peut réinitialiser ou désactiver tout compte de l'entreprise.
- Une entreprise ne voit jamais les données d'une autre : chaque requête filtre sur l'entreprise de la session.
- Fichiers, apparence, abonnement, intégration restent à l'administration générale.
- Chat suspendu : l'espace est fermé (connexion refusée, sessions ignorées).
- Connexion : un compte d'entreprise arrive sur `/espace` ; il n'a accès ni à `/agent` ni à `/plateforme`.

## Demande de rappel

Quand le chat (moteur `standard`, sur le web) n'a pas la réponse, il propose « Être rappelé ». Un petit formulaire : nom, téléphone, accord explicite (« J'accepte que X me rappelle à ce numéro. Il est effacé après 30 jours. »). Le numéro ne passe pas par les messages (qui masquent les numéros). La question jointe est masquée. Au plus 3 demandes par heure et par client. Effacement automatique 30 jours après la demande, par la minuterie.

## Laissé au constructeur

Mise en page fine, textes d'aide, graphiques (barres simples, accessibles, avec tableau de valeurs).

## Hors champ

Dépôt de fichiers par l'entreprise, paiement en ligne, notifications push, demande de rappel sur Telegram/WhatsApp.
