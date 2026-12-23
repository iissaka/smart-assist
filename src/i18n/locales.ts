/**
 * Ajouter une langue : 1) l'ajouter ici, 2) compléter les textes que TypeScript signale alors comme manquants,
 * 3) importer et faire valider des documents dans cette langue (à défaut, la version française sert de repli).
 */
export const LOCALES = ["fr", "ha"] as const;
export type Locale = (typeof LOCALES)[number];
export type L = Record<Locale, string>;
export const LOCALE_NAMES: L = { fr: "Français", ha: "Hausa" };
export const isLocale = (v: unknown): v is Locale => LOCALES.includes(v as Locale);
