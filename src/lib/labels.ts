import type { CaseStatus, Outcome } from "@/server/cases/status";
import type { L } from "@/i18n/locales";

export const STATUS: Record<CaseStatus, L & { tone: "wait" | "work" | "check" | "done" | "off" }> = {
  submitted: { fr: "En attente", ha: "Ana jira", tone: "wait" },
  accepted: { fr: "Pris en charge", ha: "An karɓa", tone: "work" },
  in_progress: { fr: "En cours", ha: "Ana aiki", tone: "work" },
  info_requested: { fr: "Complément à vérifier", ha: "Ana neman ƙarin bayani", tone: "check" },
  closed: { fr: "Terminé", ha: "An gama", tone: "done" },
  cancelled: { fr: "Annulé par le client", ha: "An janye", tone: "off" },
  expired: { fr: "Expiré", ha: "Lokaci ya ƙare", tone: "off" },
};
export const OUTCOME: Record<Outcome, string> = {
  resolved: "Résolu", partially_resolved: "Partiellement résolu", escalated: "Transmis à un autre service", not_resolved: "Non résolu", no_show: "Client non venu",
};
export const PRIORITY = { normal: "Normale", elevated: "Élevée", high: "Haute" } as const;
export const KIND: Record<"agence" | "point_agree" | "revendeur", L> = {
  agence: { fr: "Agence", ha: "Ofis" },
  point_agree: { fr: "Point agréé", ha: "Wuri mai izini" },
  revendeur: { fr: "Revendeur, capacités non confirmées", ha: "Mai sayarwa, ba a tabbatar da hidimominsa ba" },
};
export const EVENT: Record<string, string> = {
  submitted: "Dossier transmis par le client", walk_in: "Visite sans dossier enregistrée", arrive: "Arrivée du client", accept: "Prise en charge",
  start: "Début du traitement", request_info: "Complément demandé au client", client_reply: "Réponse du client", resume: "Reprise du dossier",
  close: "Clôture", consent_revoked: "Demande annulée par le client", expired: "Expiration du dossier",
};
/** Actions du journal de l'administration générale. Action inconnue : son nom technique s'affiche. */
export const JOURNAL: Record<string, string> = {
  "company.create": "Chat créé", "company.suspend": "Chat suspendu", "company.resume": "Chat réactivé", "company.suspend.subscription": "Suspendu : abonnement expiré",
  "company.look": "Apparence changée", "company.logo": "Logo changé", "file.add": "Fichier ajouté", "file.remove": "Fichier retiré",
  "question.answer": "Réponse apprise", "question.dismiss": "Question écartée", "request.close": "Demande classée",
  "plan.save": "Formule enregistrée", "subscription.create": "Abonnement enregistré", "payment.create": "Paiement noté",
  "report.settings": "Envoi des rapports réglé", "report.create": "Rapport créé", "report.email": "Rapport envoyé par e-mail", "report.whatsapp": "Rapport envoyé par WhatsApp",
  "channel.telegram.save": "Telegram branché", "channel.telegram.remove": "Telegram retiré", "channel.whatsapp.save": "WhatsApp branché", "channel.whatsapp.remove": "WhatsApp retiré",
  "user.create": "Compte créé", "user.reset": "Nouveau mot de passe", "user.enable": "Compte réactivé", "user.disable": "Compte désactivé",
};

export const ROLE = { agent: "Agent", supervisor: "Superviseur", admin: "Administration", owner: "Gérant", member: "Employé" } as const;
export const WEEKDAYS: L[] = [
  { fr: "lundi", ha: "Litinin" }, { fr: "mardi", ha: "Talata" }, { fr: "mercredi", ha: "Laraba" }, { fr: "jeudi", ha: "Alhamis" },
  { fr: "vendredi", ha: "Jumma'a" }, { fr: "samedi", ha: "Asabar" }, { fr: "dimanche", ha: "Lahadi" },
];
export const SERVICE: Record<string, L> = {
  sim_identification: { fr: "Identification SIM", ha: "Rajistar katin SIM" },
  sim_lost: { fr: "SIM perdue ou bloquée", ha: "SIM ya ɓace ko an kulle" },
  airtel_money: { fr: "Airtel Money", ha: "Airtel Money" },
  bundles_recharge: { fr: "Forfaits et recharges", ha: "Kunshi da saka kati" },
  esim: { fr: "eSIM", ha: "eSIM" },
  connectivity: { fr: "Réseau et Internet", ha: "Sadarwa da intanet" },
};
