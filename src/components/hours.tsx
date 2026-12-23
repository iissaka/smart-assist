import { AlertTriangle, CheckCircle2, CircleHelp, Clock } from "lucide-react";
import type { Locale } from "@/i18n/locales";
import { UI } from "@/i18n/ui";
import { date } from "@/lib/format";
import { WEEKDAYS } from "@/lib/labels";
import type { HourRange, HoursView } from "@/server/locations/hours";

/** Un horaire est toujours accompagné de sa fiabilité : jamais l'un sans l'autre. */
export function HoursLine({ hours, locale }: { hours: HoursView; locale: Locale }) {
  const t = UI[locale];
  const main = hours.state === "open" ? `${t.open_until} ${hours.until}`
    : hours.usualCloses ? (hours.state === "closed" ? `${t.closed}, ${t.usually_closed_at.toLowerCase()} ${hours.usualCloses}` : `${t.usually_closed_at} ${hours.usualCloses}`)
    : hours.state === "unknown" ? (hours.unconfirmedClosure ? t.unconfirmed_closure : t.hours_unknown)
    : hours.next ? `${t.closed_opens} ${hours.next.isToday ? t.today_at : `${WEEKDAYS[hours.next.weekday - 1]![locale]} ${t.at}`} ${hours.next.opens}` : t.closed;
  const [Icon, tone, text] =
    hours.reliability === "verified" ? [CheckCircle2, "text-done", `${t.verified_on} ${date(hours.verifiedAt!)}`] as const
    : hours.reliability === "stale" ? [AlertTriangle, "text-wait", `${t.stale} (${date(hours.verifiedAt!)})`] as const
    : hours.reliability === "unverified" ? [AlertTriangle, "text-wait", t.unverified] as const
    : [CircleHelp, "text-wait", hours.usualCloses ? t.opening_unknown : t.hours_unknown_hint] as const;
  return (
    <div className="text-[15px]">
      <p className={`flex items-center gap-1.5 font-semibold ${hours.state === "open" ? "text-done" : hours.state === "unknown" ? "text-wait" : "text-ink"}`}>
        <Clock aria-hidden className="size-4 shrink-0" />{main}
      </p>
      <p className={`flex items-center gap-1.5 ${tone}`}><Icon aria-hidden className="size-4 shrink-0" />{text}</p>
    </div>
  );
}

export function WeekHours({ ranges, locale }: { ranges: HourRange[]; locale: Locale }) {
  if (!ranges.length) return <p>{UI[locale].hours_unknown}</p>;
  return (
    <table className="num w-full text-[15px]">
      <tbody>
        {WEEKDAYS.map((d, i) => {
          const day = ranges.filter((r) => r.weekday === i + 1);
          return (
            <tr key={d.fr}>
              <th scope="row" className="py-0.5 pr-3 text-left font-normal capitalize">{d[locale]}</th>
              <td className="py-0.5">{day.length ? day.map((r) => `${r.opens} – ${r.closes}`).join(", ") : UI[locale].closed_day}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
