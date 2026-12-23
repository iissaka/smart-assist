import { normalize } from "@/lib/text";

export type RedactionKind = "secret" | "identifier" | "phone";
export interface Redaction { text: string; kinds: RedactionKind[] }

const SECRET_WORD = /\b(pin|otp|code secret|code pin|mot de passe|password|code de (?:confirmation|validation|verification)|lambar sirri|kalmar sirri)\b/;

/**
 * Masque les secrets et identifiants AVANT stockage, journalisation ou envoi à un modèle.
 * Volontairement large : mieux vaut masquer un nombre anodin que conserver un PIN.
 */
export function redact(input: string): Redaction {
  const kinds = new Set<RedactionKind>();
  const hasSecretWord = SECRET_WORD.test(normalize(input));

  let text = input.replace(/(?<![\p{L}\d])\+?\d(?:[\s.\-]?\d)*(?![\p{L}\d])/gu, (m) => {
    const digits = m.replace(/\D/g, "");
    if (hasSecretWord && digits.length >= 4 && digits.length <= 8) {
      kinds.add("secret");
      return "[code masqué]";
    }
    if (digits.length >= 8 && digits.length <= 13) {
      kinds.add("phone");
      return `[numéro se terminant par ${digits.slice(-2)}]`;
    }
    if (digits.length > 13) {
      kinds.add("identifier");
      return "[identifiant masqué]";
    }
    return m;
  });

  // « mon mot de passe est Azerty! » : valeur non numérique
  text = text.replace(
    /((?:mot de passe|password|lambar sirri|kalmar sirri)\s*(?:est|is|:|=|shine|ce)\s*)(\S+)/giu,
    (all, lead: string, value: string) => {
      if (value.startsWith("[")) return all;
      kinds.add("secret");
      return `${lead}[code masqué]`;
    },
  );
  return { text, kinds: [...kinds] };
}
