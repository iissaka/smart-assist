import { normalize } from "@/lib/text";

const RULES: [string, RegExp][] = [
  ["demande_secret", /\b(donnez|envoyez|communiquez|indiquez|saisissez|tapez|partagez|quel est|aiko|fada mini|ba ni|rubuta)\b[^.!?\n]{0,50}\b(pin|otp|mot de passe|code secret|lambar sirri)\b/],
  ["operation_pretendue", /\b(j'ai|nous avons|je viens de|na riga na)\b[^.!?\n]{0,30}\b(verifie|consulte|modifie|active|desactive|bloque|debloque|enregistre|transfere|rembourse|valide|duba|canza|kunna)\b[^.!?\n]{0,40}\b(compte|ligne|sim|numero|identite|solde|transaction|asusu|layi|layin)\b/],
  ["titulaire_affirme", /\b(votre|la) (ligne|sim|carte sim) est (bien )?(enregistree|identifiee) (au nom|a votre nom)\b/],
  ["sanction_affirmee", /\b(votre|la) (ligne|sim|carte sim|numero) (sera|va etre) (bloquee?|suspendue?|desactivee?|coupee?|resiliee?)\b/],
];
const SAFE = /\b(ne|n'|jamais|sans|kada|kar)\b[^.!?\n]{0,25}$/;

/** Contrôle le texte d'un modèle avant affichage. Renvoie les règles violées. */
export function checkOutput(text: string): string[] {
  const t = normalize(text);
  return RULES.filter(([, re]) =>
    [...t.matchAll(new RegExp(re.source, "g"))].some((m) => !SAFE.test(t.slice(Math.max(0, m.index - 40), m.index)) && !/\bjamais\b/.test(m[0])),
  ).map(([name]) => name);
}
