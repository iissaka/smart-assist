import { config } from "../config";

export const STALE_AFTER_DAYS = 90;
export interface HourRange { weekday: number; opens: string; closes: string }
export interface ExceptionDay { date: string; isClosed: boolean; opens: string | null; closes: string | null; reason: string; isConfirmed: boolean }
export interface HoursInput {
  status: "verified" | "unverified" | "unknown"; verifiedAt: string | null; ranges: HourRange[]; exceptions: ExceptionDay[];
  /** Heure de fermeture habituelle, quand le reste de l'horaire est inconnu. */
  usualCloses?: string | null;
}
export interface HoursView {
  state: "open" | "closed" | "unknown";
  /** Heure de fermeture si ouvert. */
  until: string | null;
  next: { weekday: number; opens: string; isToday: boolean } | null;
  reliability: "verified" | "stale" | "unverified" | "unknown";
  verifiedAt: string | null;
  today: ExceptionDay | null;
  /** Fermeture signalée aujourd'hui mais non confirmée. */
  unconfirmedClosure: boolean;
  usualCloses: string | null;
}

function localParts(now: Date) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: config.timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay() || 7;
  return { date, time: `${p.hour}:${p.minute}`, weekday };
}
export const localDate = (now = new Date()) => localParts(now).date;
const shift = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export function viewHours(h: HoursInput, now = new Date()): HoursView {
  const { date, time, weekday } = localParts(now);
  const today = h.exceptions.find((e) => e.date === date) ?? null;
  const ageDays = h.verifiedAt ? (Date.parse(date) - Date.parse(h.verifiedAt)) / 86_400_000 : Infinity;
  const reliability = h.status === "unknown" || !h.ranges.length ? "unknown"
    : h.status === "unverified" ? "unverified" : ageDays > STALE_AFTER_DAYS ? "stale" : "verified";
  const base = { reliability, verifiedAt: h.verifiedAt, today, unconfirmedClosure: !!today?.isClosed && !today.isConfirmed, usualCloses: reliability === "unknown" ? h.usualCloses ?? null : null } as const;
  // Après l'heure habituelle, « fermé » est sûr ; avant, l'ouverture reste à confirmer.
  if (reliability === "unknown") return { ...base, state: base.usualCloses && time >= base.usualCloses ? "closed" : "unknown", until: null, next: null };

  const rangesOn = (d: string, wd: number) => {
    const ex = h.exceptions.find((e) => e.date === d && e.isConfirmed);
    if (ex?.isClosed) return [];
    if (ex?.opens && ex.closes) return [{ opens: ex.opens, closes: ex.closes }];
    return h.ranges.filter((r) => r.weekday === wd).sort((a, b) => a.opens.localeCompare(b.opens));
  };
  const todays = rangesOn(date, weekday);
  const current = todays.find((r) => r.opens <= time && time < r.closes);
  if (current) return { ...base, state: base.unconfirmedClosure ? "unknown" : "open", until: current.closes, next: null };

  const later = todays.find((r) => r.opens > time);
  if (later) return { ...base, state: "closed", until: null, next: { weekday, opens: later.opens, isToday: true } };
  for (let i = 1; i <= 7; i++) {
    const wd = ((weekday - 1 + i) % 7) + 1;
    const r = rangesOn(shift(date, i), wd)[0];
    if (r) return { ...base, state: "closed", until: null, next: { weekday: wd, opens: r.opens, isToday: false } };
  }
  return { ...base, state: "closed", until: null, next: null };
}
