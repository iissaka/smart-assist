type Rgb = [number, number, number];
const parse = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const hex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const mix = (a: Rgb, b: Rgb, t: number) => a.map((v, i) => v + (b[i]! - v) * t) as Rgb;
const light = (c: Rgb) => { const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }) as Rgb; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const onWhite = (c: Rgb) => 1.05 / (light(c) + 0.05);
const BLACK: Rgb = [0, 0, 0], WHITE: Rgb = [255, 255, 255];

/** Toutes les teintes du chat, tirées de la seule couleur de l'entreprise. Une couleur trop claire est foncée jusqu'à rester lisible. */
export function theme(color: string): Record<string, string> {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return {};
  let c = parse(color);
  for (let i = 0; onWhite(c) < 4.6 && i < 40; i++) c = mix(c, BLACK, 0.05);
  return {
    "--color-brand": hex(c), "--brand-rgb": c.map(Math.round).join(", "), "--color-brand-dark": hex(mix(c, BLACK, 0.22)), "--color-brand-deep": hex(mix(c, BLACK, 0.5)),
    "--color-brand-tint": hex(mix(c, WHITE, 0.91)),
  };
}
/** Couleur de la plateforme elle-même, neutre pour ne concurrencer aucune marque. */
export const PLATFORM = "#1f2937";
/** Bleu de la console d'administration générale. */
export const CONSOLE = "#04a9f5";
