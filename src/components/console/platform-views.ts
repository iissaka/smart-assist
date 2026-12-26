/** Écrans de l'administration générale. Lu par la page serveur et par la console (module sans "use client"). */
export type View = "tableau" | "entreprises" | "abonnements" | "demandes" | "journal";
export const PLATFORM_VIEWS: View[] = ["tableau", "entreprises", "abonnements", "demandes", "journal"];
