/** Ce que le réseau de neurones sait reconnaître. L'ordre est celui des sorties du modèle : ajouter à la fin, puis réentraîner. */
export const LABELS = [
  "sim_identification", "sim_lost", "airtel_money", "bundles_recharge", "esim", "connectivity", "products_info",
  "portabilite", "sim-mineur", "itinerance", "documents-visite", "changer-titulaire", "connaitre-numero", "sim-4g", "airtel-money-debuter", "forfaits-tarifs",
  "point", "greeting", "thanks", "bye", "who", "upset", "ack", "unknown",
] as const;
export type Label = (typeof LABELS)[number];

export const LABEL_NAMES: Record<Label, string> = {
  sim_identification: "Identification de la SIM", sim_lost: "SIM perdue, volée ou bloquée", airtel_money: "Problème Airtel Money", bundles_recharge: "Forfait ou recharge",
  esim: "eSIM", connectivity: "Réseau ou Internet", products_info: "Produits et services", portabilite: "Garder son numéro en changeant d'opérateur", "sim-mineur": "SIM pour un mineur",
  itinerance: "Utiliser sa ligne à l'étranger", "documents-visite": "Papiers à apporter", "changer-titulaire": "Mettre la ligne à son nom", "connaitre-numero": "Connaître son numéro",
  "sim-4g": "SIM 4G ou 5G", "airtel-money-debuter": "Ouvrir ou utiliser Airtel Money", "forfaits-tarifs": "Prix des forfaits", point: "Trouver une agence ou un agent",
  greeting: "Bonjour", thanks: "Merci", bye: "Au revoir", who: "Qui êtes-vous ?", upset: "Client mécontent", ack: "D'accord", unknown: "Hors sujet",
};
