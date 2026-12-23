"use client";
import { Car, CircleCheck, Footprints, Navigation } from "lucide-react";
import { useUi } from "@/i18n/provider";
import { date } from "@/lib/format";
import { KIND, SERVICE } from "@/lib/labels";
import { addressOf, directionsUrl, NEAR_KM } from "@/lib/maps";
import type { MessagePayload } from "@/server/conversation/service";
import { distanceKm, estimateMinutes, type LatLng } from "@/server/locations/geo";
import { HoursLine, WeekHours } from "./hours";
import { LiveMap } from "./live-map";
import { Badge } from "./ui";

type PointsPanel = Extract<NonNullable<MessagePayload["panel"]>, { type: "points" }>;

/**
 * Points de service proposés par le conseiller, du plus proche au plus éloigné.
 * Les distances sont calculées dans le navigateur : la position exacte ne quitte pas le téléphone pour être enregistrée.
 */
export function PointsCard({ panel, here, active, busy, onChoose }: {
  panel: PointsPanel; here: (LatLng & { accuracy: number }) | null; active: boolean; busy: boolean; onChoose: (id: string, name: string) => void;
}) {
  const { t, locale } = useUi();
  const points = panel.points ?? [];
  if (!points.length) return null;
  const origin = (panel.shared && here) || panel.origin || null;
  const isNear = (p: LatLng) => (origin ? distanceKm(origin, p) <= NEAR_KM : null);
  return (
    <div className="card mt-3 overflow-hidden" data-testid="points">
      <LiveMap me={panel.shared ? here : null} origin={origin} originLabel={panel.shared && here ? t("you_are_here") : (panel.place ?? t("you_are_here"))} points={points.map((p) => ({ lat: p.lat, lng: p.lng, name: p.name, near: isNear(p) }))} label={t("map_label")} className="h-72 w-full sm:h-80" />
      <ol className="divide-y divide-line">
        {points.map((p, i) => {
          const km = origin ? Math.round(distanceKm(origin, p) * 10) / 10 : null;
          const onFoot = km !== null && km < 3;
          const minutes = km === null || km > 80 ? null : onFoot ? estimateMinutes(km).walk : estimateMinutes(km).drive;
          const near = isNear(p);
          const Way = onFoot ? Footprints : Car;
          const offers = !panel.service || panel.service === "other" || panel.service === "products_info" || p.services.includes(panel.service);
          return (
            <li key={p.id} className="p-4" data-testid="point">
              <div className="flex gap-3">
                <span aria-hidden className={`grid size-8 shrink-0 place-items-center rounded-full text-[15px] font-bold text-white ${near === null ? "bg-ink" : near ? "bg-done" : "bg-far"}`}>{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="text-[17px] font-bold leading-tight">{p.name}</span>{near !== null && <Badge tone={near ? "done" : "alert"}>{near ? t("is_near") : t("is_far")}</Badge>}</p>
                  <p className="text-[15px] text-muted">{KIND[p.kind][locale]}. {addressOf(p)}</p>
                  {km !== null && (
                    <p className={`mt-1 flex items-center gap-1.5 text-[15px] font-semibold ${near ? "text-done" : "text-alert"}`}>
                      <Way aria-hidden className="size-4 shrink-0" />{km.toLocaleString("fr-FR")} km{minutes !== null && `, ≈ ${minutes} min ${onFoot ? t("walk") : t("drive")}`}
                    </p>
                  )}
                  <div className="mt-1"><HoursLine hours={p.hours} locale={locale} /></div>
                  {p.phone && <p className="mt-1 text-[15px]">{t("phone")} : <a href={`tel:${p.phone.replace(/[^+\d]/g, "")}`} className="font-semibold underline underline-offset-4">{p.phone}</a></p>}
                  {offers && p.services.includes(panel.service ?? "") && <p className="mt-1 flex items-center gap-1.5 text-[15px]"><CircleCheck aria-hidden className="size-4 text-done" />{t("service_ok")} : {SERVICE[panel.service!]?.[locale]}</p>}
                  {!p.acceptsCases && <p className="mt-1 text-[15px] text-muted">{t("no_case")}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {active && p.acceptsCases && (
                      <button type="button" disabled={busy} className={`btn ${i === 0 ? "btn-primary" : "btn-line"}`} aria-label={`${t("choose")} : ${p.name}`} onClick={() => onChoose(p.id, p.name)}>{t("choose")}</button>
                    )}
                    <a href={directionsUrl(p)} target="_blank" rel="noreferrer" className="btn btn-line"><Navigation aria-hidden className="size-4" />{t("directions")}</a>
                  </div>
                  <details className="mt-2 text-[15px]">
                    <summary className="w-fit font-semibold text-brand-dark underline decoration-brand/40 underline-offset-4">{t("hours")}</summary>
                    <div className="mt-2 max-w-sm space-y-2">
                      <WeekHours ranges={p.ranges} locale={locale} />
                      {p.hoursSource && <p className="break-words text-muted">{t("source")} : {p.hoursSource}</p>}
                      {p.exceptions.length > 0 && (
                        <ul>{p.exceptions.map((e) => <li key={e.date}>{date(e.date)} : {e.isClosed ? t("closed_day") : `${e.opens} – ${e.closes}`}{e.reason && `, ${e.reason.toLowerCase()}`}{!e.isConfirmed && ` (${t("unconfirmed")})`}</li>)}</ul>
                      )}
                    </div>
                  </details>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
