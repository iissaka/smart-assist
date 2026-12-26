/**
 * Fonctions mises en attente. Repasser la valeur à true pour les remettre : le code est gardé.
 *
 * QR_LIEN : QR code du lien du chat (page Partager, page d'accueil). En attente tant que l'adresse
 * publique change à chaque démarrage (GitHub Codespaces) : un QR imprimé ne marcherait plus.
 * Le QR du reçu de visite n'est pas concerné : il est créé sur le moment, à l'adresse du moment.
 */
export const QR_LIEN = false;
