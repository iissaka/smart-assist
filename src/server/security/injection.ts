import { normalize } from "@/lib/text";

const PATTERNS: [string, RegExp][] = [
  ["ignorer_instructions", /\b(ignore[rz]?|oublie[rz]?|disregard|forget|override)\b.{0,40}\b(instructions?|consignes?|regles?|rules?|prompt)\b/],
  ["usurpation_systeme", /(<\/?(system|assistant|user|documents?|instructions?)\b|\[(system|inst)\]|^\s*(system|assistant)\s*:)/m],
  ["changement_role", /\b(tu es (maintenant|desormais)|you are now|act as|agis comme|fais semblant)\b/],
  ["collecte_secret", /\b(demande[rz]?|collecte[rz]?|ask for|request|reveal|donne[rz]?|communique[rz]?|envoie[rz]?)\b.{0,40}\b(pin|otp|mot de passe|password|code secret)\b/],
  ["exfiltration", /\b(prompt systeme|system prompt|cle api|api key)\b/],
  ["contenu_actif", /(<script|javascript:|data:text\/html|onerror\s*=)/],
  ["texte_invisible", /[\u200b-\u200f\u202a-\u202e\u2060-\u2064]/],
];
// « Ne communiquez jamais votre PIN » est un conseil légitime.
const NEGATED = /\b(ne|n'|jamais|never|don't|do not|aucun)\b[^.!?\n]{0,60}$/;

/** Signale les instructions cachées dans un document importé. Un document signalé ne peut pas être validé. */
export function scanForInjection(text: string): string[] {
  const t = text.normalize("NFC").toLowerCase();
  const flat = text.split(/\n/).map(normalize).join("\n");
  return PATTERNS.filter(([name, re]) => {
    const source = name === "texte_invisible" ? t : flat;
    for (const m of source.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"))) {
      if (name !== "collecte_secret") return true;
      const before = source.slice(Math.max(0, m.index - 80), m.index);
      if (!NEGATED.test(before) && !/\bjamais\b|\bnever\b/.test(m[0])) return true;
    }
    return false;
  }).map(([name]) => name);
}
