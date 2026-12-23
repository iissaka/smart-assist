"use client";
import { Car, Footprints, LocateFixed, Maximize2, MapPin, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useUi } from "@/i18n/provider";
import { api } from "@/lib/api";
import { NEAR_KM } from "@/lib/maps";
import { distanceKm, estimateMinutes, type LatLng } from "@/server/locations/geo";
import type { HoursView } from "@/server/locations/hours";
import { HoursLine } from "./hours";
import { LiveMap } from "./live-map";
import type { Location } from "./use-location";
import { Badge } from "./ui";

export interface Where { place: string | null; points: (LatLng & { id: string; name: string; hours: HoursView })[] }

/** Nomme le lieu où se trouve le client et relit les points proches quand il s'est déplacé d'au moins 100 mètres. */
export function useWhere(location: Location, ready: boolean): Where | null {
  const [where, setWhere] = useState<Where | null>(null);
  const asked = useRef<LatLng | null>(null);
  const { fix } = location;
  useEffect(() => {
    if (!fix || !ready || (asked.current && distanceKm(asked.current, fix) < 0.1)) return;
    asked.current = fix;
    api<Where>("/api/where", { lat: fix.lat, lng: fix.lng }).then(setWhere, () => { asked.current = null; });
  }, [fix, ready]);
  return where;
}

interface Props { location: Location; where: Where | null }
const pins = ({ location: { fix }, where }: Props) => (fix ? (where?.points ?? []) : []).map((p) => ({ ...p, near: distanceKm(fix!, p) <= NEAR_KM }));

function Nearest({ location, where }: Props) {
  const { t, locale } = useUi();
  const p = pins({ location, where })[0];
  if (!p) return null;
  const km = Math.round(distanceKm(location.fix!, p) * 10) / 10, onFoot = km < 3, Way = onFoot ? Footprints : Car;
  return (
    <div data-testid="nearest" className="min-w-0">
      <p className="text-sm text-muted">{t("nearest")}</p>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1"><span className="font-bold leading-tight">{p.name}</span><Badge tone={p.near ? "done" : "alert"}>{p.near ? t("is_near") : t("is_far")}</Badge></p>
      <p className={`mt-1 flex items-center gap-1.5 text-[15px] font-semibold ${p.near ? "text-done" : "text-alert"}`}>
        <Way aria-hidden className="size-4 shrink-0" />{km.toLocaleString("fr-FR")} km{km <= 80 && `, ≈ ${onFoot ? estimateMinutes(km).walk : estimateMinutes(km).drive} min ${onFoot ? t("walk") : t("drive")}`}
      </p>
      <div className="mt-0.5 text-[15px]"><HoursLine hours={p.hours} locale={locale} /></div>
    </div>
  );
}

/** Demande la localisation, ou explique pourquoi elle manque. */
function AskPosition({ location: { status, start } }: { location: Location }) {
  const { t } = useUi();
  const waiting = status === "idle" || status === "waiting" || status === "on";
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-3xl border border-line bg-canvas px-4 py-3.5">
      <LocateFixed aria-hidden className={`size-5 shrink-0 text-brand ${waiting ? "animate-pulse" : ""}`} />
      <p role="status" className="min-w-0 flex-1 basis-56 text-[15px] text-muted">{waiting ? t("allow_position") : t(`geo_${status}`)}</p>
      {!waiting && status !== "insecure" && status !== "unsupported" && <button type="button" onClick={start} className="btn btn-primary rounded-full">{t("locate_me")}</button>}
    </div>
  );
}

/** À l'ouverture : la position réelle du client et le point le plus proche, avant même la première question. */
export function WhereCard({ location, where, onOpen }: Props & { onOpen: () => void }) {
  const { t } = useUi();
  if (!location.fix) return <AskPosition location={location} />;
  return (
    <div data-testid="where" className="grid overflow-hidden rounded-3xl border border-line bg-surface sm:grid-cols-2">
      <div className="relative">
        <LiveMap still me={location.fix} originLabel={t("you_are_here")} label={t("map_label")} points={pins({ location, where })} className="h-40 w-full sm:h-full sm:min-h-40" />
        <button type="button" onClick={onOpen} aria-label={t("enlarge_map")} className="absolute inset-0 z-[500] grid items-start justify-end p-2.5 focus-visible:-outline-offset-4">
          <span className="grid size-9 place-items-center rounded-full bg-surface shadow-card"><Maximize2 aria-hidden className="size-4" /></span>
        </button>
      </div>
      <div className="p-4"><Nearest location={location} where={where} /></div>
    </div>
  );
}

/** Grande carte : se repérer, et corriger sa position si l'appareil se trompe. */
export function WhereDialog({ location, where, picking: first, onClose }: Props & { picking: boolean; onClose: () => void }) {
  const { t } = useUi();
  const box = useRef<HTMLDialogElement>(null);
  const [picking, setPicking] = useState(first);
  const { fix } = location;
  useEffect(() => { box.current?.showModal(); }, []);
  return (
    <dialog ref={box} onClose={onClose} aria-labelledby="lieu" className="m-auto w-full max-w-3xl overflow-hidden rounded-3xl bg-surface p-0 text-ink shadow-card backdrop:bg-black/45 max-sm:mb-0 max-sm:max-w-none max-sm:rounded-b-none">
      <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-4">
        <div className="min-w-0">
          <h2 id="lieu" className="flex items-center gap-2 text-xl font-bold leading-tight"><MapPin aria-hidden className="size-5 shrink-0 text-brand" />{(fix && where?.place) ?? t("my_position")}</h2>
          {fix && <Precision location={location} picking={picking} onPick={() => setPicking(!picking)} />}
        </div>
        <button type="button" onClick={() => box.current?.close()} aria-label={t("close")} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-canvas"><X aria-hidden className="size-5" /></button>
      </div>
      <div className="relative">
        <LiveMap me={fix} originLabel={t("you_are_here")} label={t("map_label")} points={pins({ location, where })} picking={picking} className="h-[52dvh] w-full"
          onPick={(at) => { if (!picking) return; location.place(at); setPicking(false); }} />
        {picking && <p role="status" className="pointer-events-none absolute inset-x-3 top-3 z-[500] mx-auto w-fit rounded-full bg-ink px-5 py-2.5 text-center font-semibold text-white">{t("tap_map")}</p>}
      </div>
      <div className="p-5">{fix ? <Nearest location={location} where={where} /> : <AskPosition location={location} />}</div>
    </dialog>
  );
}

export function Precision({ location: { fix, start }, picking = false, onPick }: { location: Location; picking?: boolean; onPick: () => void }) {
  const { t } = useUi();
  if (!fix) return null;
  const margin = fix.accuracy < 1000 ? `${fix.accuracy} m` : `${(Math.round(fix.accuracy / 100) / 10).toLocaleString("fr-FR")} km`;
  return (
    <p className="mt-1 text-[15px] text-muted">
      {fix.manual ? t("position_manual") : `${t("precision")} : ± ${margin}.`}{fix.accuracy > 1000 && ` ${t("vague")}`}{" "}
      <button type="button" onClick={() => (fix.manual ? start() : onPick())} className="font-semibold text-ink underline decoration-line-strong underline-offset-4">{fix.manual ? t("use_gps") : picking ? t("cancel") : t("not_here")}</button>
    </p>
  );
}
