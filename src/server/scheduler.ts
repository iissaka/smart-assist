import { suspendExpired } from "./billing/service";
import { config } from "./config";
import { asSystem } from "./db";
import { mailConfigured } from "./mail";
import { emailReportById, generateReport } from "./reports/service";
import { purgeLeads } from "./space/leads";
import { addDays, dayStart, localDate, localHour, weekday } from "./time";

/**
 * Tâches de fond : efface les demandes de rappel de plus de 30 jours, suspend les abonnements expirés, puis produit les rapports de la veille (et de la semaine,
 * le lundi) à partir de REPORT_HOUR. Peut tourner aussi souvent qu'on veut : un rapport par période.
 */
export async function tick(now: Date = new Date()): Promise<{ leads: number; suspended: number; reports: number }> {
  const today = localDate(now);
  const leads = await purgeLeads();
  const suspended = await suspendExpired(today);
  if (localHour(now) < config.reportHour) return { leads, suspended, reports: 0 };
  const base = config.appUrl ?? "http://localhost:3000";
  const due = await asSystem((tx) => tx.query<{ id: string; frequency: "daily" | "weekly"; email: string }>(
    "select id, report_frequency as frequency, report_email as email from companies where is_active and report_frequency <> 'none'"));
  let reports = 0;
  for (const c of due) {
    if (c.frequency === "weekly" && weekday(today) !== 1) continue; // le lundi, pour la semaine passée
    const first = addDays(today, c.frequency === "weekly" ? -7 : -1);
    const r = await generateReport(c.id, c.frequency, dayStart(first), dayStart(today), base);
    if (!r) continue;
    reports++;
    if (c.email && mailConfigured()) await emailReportById(r.id, base).catch(() => undefined); // l'erreur reste notée sur le rapport
  }
  return { leads, suspended, reports };
}

const g = globalThis as typeof globalThis & { __asaScheduler?: NodeJS.Timeout };
/** Toutes les 10 minutes, une seule fois par processus. SCHEDULER=off pour la désactiver. */
export function startScheduler() {
  if (g.__asaScheduler || process.env.SCHEDULER === "off") return;
  const run = () => tick().catch((e) => console.error("[minuterie]", e instanceof Error ? e.message : e));
  g.__asaScheduler = setInterval(run, 10 * 60_000);
  g.__asaScheduler.unref();
  setTimeout(run, 30_000).unref();
}
