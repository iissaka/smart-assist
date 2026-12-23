import { normalize } from "@/lib/text";

/** Français des messages courts : « bjr g acheté 1 puce » devient « bonjour j'ai achete une puce ». */
const SHORTHAND: [RegExp, string][] = [
  [/\b(bjr|bsr|slt|cc|coucou)\b/g, "bonjour"], [/(^|[^\d\s] )g (?=[a-z])/g, "$1j'ai "], [/\bj ai\b/g, "j'ai"], [/(^| )c (?=[a-z])/g, "$1c'est "],
  [/\b1 (?=puce|sim|carte|forfait|numero|message|agent)/g, "une "], [/\b(pb|pblm|prblm|probl)\b/g, "probleme"], [/\b(tel|fone|portab)\b/g, "telephone"],
  [/\b(cmt|comen|koman|coment)\b/g, "comment"], [/\b(pk|pq|pkoi|pourkoi)\b/g, "pourquoi"], [/\b(kelkun|qqn|qlqn|quelqun)\b/g, "quelqu'un"],
  [/\b(resau|rezo|reso|reseaux)\b/g, "reseau"], [/\b(cnx|conexion|conection|connection)\b/g, "connexion"], [/\bforfai\b/g, "forfait"],
  [/\b(mrc|mci)\b/g, "merci"], [/\bnum\b/g, "numero"], [/\bpr\b/g, "pour"], [/\b(koi|kwa)\b/g, "quoi"], [/\b(airtelmoney|airtel mony|airtel monnaie)\b/g, "airtel money"],
];
export const clean = (text: string) => SHORTHAND.reduce((t, [re, to]) => t.replace(re, to), normalize(text));
