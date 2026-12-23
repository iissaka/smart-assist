import { config } from "./config";

/** Jours au format AAAA-MM-JJ, dans le fuseau de la plateforme (Africa/Niamey par défaut). */
const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: config.timezone, year: "numeric", month: "2-digit", day: "2-digit" });
const hourFormat = new Intl.DateTimeFormat("en-GB", { timeZone: config.timezone, hour: "2-digit", hourCycle: "h23" });
const wallFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: config.timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

export const localDate = (d: Date = new Date()) => dayFormat.format(d);
export const localHour = (d: Date = new Date()) => Number(hourFormat.format(d));

export function addDays(day: string, n: number) {
  const t = Date.parse(`${day}T00:00:00Z`) + n * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}
/** 0 = dimanche, 1 = lundi… */
export const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();

/** Instant où commence ce jour dans le fuseau de la plateforme. */
export function dayStart(day: string): Date {
  const guess = Date.parse(`${day}T00:00:00Z`);
  const wall = wallFormat.format(new Date(guess)).replace(", ", "T");
  const offset = Date.parse(`${wall}Z`) - guess; // décalage du fuseau à cet instant
  return new Date(guess - offset);
}
