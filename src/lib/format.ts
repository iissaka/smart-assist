// Fuseau fixe : même rendu sur le serveur et dans le navigateur.
const tz = "Africa/Niamey";
const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-FR", { timeZone: tz, ...o });
const DATE = f({ day: "numeric", month: "short", year: "numeric" });
const DATETIME = f({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const TODAY = f({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const TIME = f({ hour: "2-digit", minute: "2-digit" });
const DAY = f({ weekday: "short", day: "numeric" });

type D = Date | string;
export const date = (d: D) => DATE.format(new Date(d));
export const dateTime = (d: D) => DATETIME.format(new Date(d));
export const longDate = (d: D) => TODAY.format(new Date(d));
export const time = (d: D) => TIME.format(new Date(d));
export const shortDay = (d: D) => DAY.format(new Date(d));

export function duration(min: number | null): string {
  if (min === null) return "—";
  if (min < 1) return "< 1 min";
  if (min < 60) return `${Math.round(min)} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} h ${String(Math.round(min % 60)).padStart(2, "0")}`;
  return `${Math.round(h / 24)} j`;
}
export const elapsed = (from: D, to: D = new Date()) => duration((new Date(to).getTime() - new Date(from).getTime()) / 60_000);
export const percent = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)} %`);
