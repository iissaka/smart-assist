import type { Locale } from "@/i18n/locales";
import { guess } from "./brain";
import type { Label } from "./brain/labels";
import { clean } from "./clean";
import type { DomainCode } from "../workflow/definitions";

export type Smalltalk = "greeting" | "thanks" | "bye" | "who" | "upset" | "ack";
export interface Understanding {
  /** Sens le plus probable selon le réseau. */
  label: Label;
  /** Sa probabilité, de 0 à 1. En dessous de CONFIDENT, le conseiller demande une précision au lieu de deviner. */
  confidence: number;
  domain: DomainCode | null;
  /** Question courante qui a son propre document : la réponse est directe, sans passer par des questions. */
  faq: string | null;
  smalltalk: Smalltalk | null;
  offTopic: boolean;
  wantsPoint: boolean;
  isQuestion: boolean;
  locale: Locale | null;
}
export const CONFIDENT = 0.4;
/** Exigé pour quitter une question en cours et changer de sujet. */
export const SURE = 0.65;

const HA_WORDS = /\b(ina|kuna|kuke|yaya|mene|menene|wane|nawa|ba ni|ban|na|saya|sayi|katin|layin|layina|kudi|waya|wayata|sannu|barka|gode|nake|akwai|babu|amma|saboda|don allah|yau|jiya|daga|zuwa|wannan|wajen|ofis|yana|tana|ne|ce|lambar|sirri|manta|aika|ya|ta|ba|da|dina|bata|kunshi|kunshin|rajista|sunan|unguwa|taimako|farashi|farashin)\b/g;
const FR_WORDS = /\b(je|j'ai|mon|ma|mes|le|la|les|une|un|des|est|pas|pour|avec|bonjour|comment|quel|quelle|vous|dans|chez|sur|que|qui|c'est|ca|de|du)\b/g;

export function detectLocale(normalized: string): Locale | null {
  const ha = new Set(normalized.match(HA_WORDS)).size;
  const fr = new Set(normalized.match(FR_WORDS)).size;
  if (ha >= 2 && ha > fr) return "ha";
  if (fr >= 2 && fr > ha) return "fr";
  return null;
}

const SOCIAL = new Set<Label>(["greeting", "thanks", "bye", "who", "upset", "ack"]);
const FAQ = new Set<Label>(["portabilite", "sim-mineur", "itinerance", "documents-visite", "changer-titulaire", "connaitre-numero", "sim-4g", "airtel-money-debuter", "forfaits-tarifs"]);

/** Compréhension par le réseau de neurones du projet, sur ce serveur. Les règles ne servent plus qu'à reconnaître la langue et la forme de la phrase. */
export function understandLocally(text: string): Understanding {
  const t = clean(text);
  const { label, p } = guess(text)[0]!;
  const known = p >= CONFIDENT;
  return {
    label, confidence: p,
    domain: !SOCIAL.has(label) && !FAQ.has(label) && label !== "point" && label !== "unknown" ? label as DomainCode : null,
    faq: known && FAQ.has(label) ? label : null,
    smalltalk: known && SOCIAL.has(label) ? label as Smalltalk : null,
    offTopic: known && label === "unknown",
    wantsPoint: (known && label === "point") || /\b(agences?|points? (de service|agrees?|airtel)|boutiques? airtel|ou (aller|se rendre|me rendre)|plus proches?|pres de (moi|chez moi)|wurin hidima|ofis|ofishi)\b/.test(t),
    isQuestion: text.includes("?") || /^(comment|pourquoi|quels?\b(?!')|quelles?\b|est-ce|est ce|combien|quand|ou |peut-on|puis-je|c'est combien|yaya|me yasa|mene|wane|nawa|yaushe|ko )/.test(t),
    locale: detectLocale(t),
  };
}
