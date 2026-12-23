"use client";
import "leaflet/dist/leaflet.css";
import type { LayerGroup, Map as LeafletMap } from "leaflet";
import { useEffect, useRef, useState } from "react";
import type { LatLng } from "@/server/locations/geo";

export interface MapPoint extends LatLng { name: string; near: boolean | null }

const NIAMEY: [number, number] = [13.5127, 2.1126];
const pin = (n: number, near: boolean | null) => `<svg viewBox="0 0 34 44" width="38" height="49"><path d="M17 43C7 30 1.5 24 1.5 16.5a15.5 15.5 0 0 1 31 0C32.5 24 27 30 17 43Z" fill="var(--color-${near === null ? "ink" : near ? "done" : "far"})" stroke="#fff" stroke-width="2"/><text x="17" y="22" text-anchor="middle" font-size="15" font-weight="700" fill="#fff">${n}</text></svg>`;

/**
 * Carte OpenStreetMap où l'on se déplace et zoome. Point bleu : la personne, en direct, avec la marge d'erreur de son appareil.
 * Épingles : vert si proche, rouge si loin, même numéro que dans la liste. Le serveur de l'application fournit les images de la carte.
 */
export function LiveMap({ me, origin = null, originLabel, points, label, className, picking = false, onPick, still = false }: {
  me: (LatLng & { accuracy: number }) | null; origin?: LatLng | null; originLabel: string; points: MapPoint[]; label: string; className: string;
  picking?: boolean; onPick?: (at: LatLng) => void;
  /** Vignette : ni zoom, ni déplacement. */
  still?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<{ L: typeof import("leaflet"); map: LeafletMap; layer: LayerGroup } | null>(null);
  const framed = useRef("");
  const pick = useRef(onPick);
  useEffect(() => { pick.current = onPick; });

  useEffect(() => {
    let gone = false, made: LeafletMap | null = null;
    void import("leaflet").then((mod) => {
      const L = (mod as unknown as { default?: typeof mod }).default ?? mod;
      if (gone || !box.current) return;
      // Sur écran tactile, un doigt fait défiler la page et deux doigts déplacent la carte.
      const touch = matchMedia("(pointer: coarse)").matches;
      made = L.map(box.current, { zoomControl: false, scrollWheelZoom: false, dragging: !touch && !still, doubleClickZoom: !still, touchZoom: !still, keyboard: !still, attributionControl: true }).setView(NIAMEY, 12);
      made.attributionControl.setPrefix(false);
      if (!still) L.control.zoom({ position: "bottomright", zoomInTitle: "Zoom avant", zoomOutTitle: "Zoom arrière" }).addTo(made);
      L.tileLayer("/api/carte/{z}/{x}/{y}", { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>' }).addTo(made);
      made.on("click", (e) => pick.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
      setMap({ L, map: made, layer: L.layerGroup().addTo(made) });
    });
    return () => { gone = true; made?.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fixé à la création
  }, []);

  const start = me ?? origin;
  const shape = JSON.stringify([points, start, me?.accuracy, originLabel]);
  useEffect(() => {
    if (!map) return;
    const { L, layer } = map;
    layer.clearLayers();
    [...points].reverse().forEach((p, k) => {
      const n = points.length - k;
      L.marker([p.lat, p.lng], { icon: L.divIcon({ className: "", html: pin(n, p.near), iconSize: [38, 49], iconAnchor: [19, 48] }), keyboard: false, title: p.name })
        .bindTooltip(document.createTextNode(p.name) as unknown as HTMLElement, { direction: "top", offset: [0, -46] }).addTo(layer);
    });
    if (start) {
      if (me && me.accuracy > 25) L.circle([me.lat, me.lng], { radius: me.accuracy, color: "#2374e1", weight: 1, fillOpacity: 0.1, interactive: false }).addTo(layer);
      L.marker([start.lat, start.lng], { icon: L.divIcon({ className: "", html: `<span class="here-dot${me ? " live" : ""}"></span>`, iconSize: [22, 22] }), interactive: false, keyboard: false, zIndexOffset: 1000 })
        .bindTooltip(document.createTextNode(originLabel) as unknown as HTMLElement, { permanent: true, direction: "bottom", offset: [0, 12], className: "here-label" }).addTo(layer);
    }
    // Recadre à la première position, puis seulement si les points changent ou si la personne s'est vraiment déplacée.
    const key = JSON.stringify([points.map((p) => p.name), start && [start.lat.toFixed(2), start.lng.toFixed(2)], me ? Math.round(Math.log2(me.accuracy)) : 0]);
    if (!start && !points.length) return;
    if (framed.current === key) return;
    framed.current = key;
    const bounds = L.latLngBounds([...(start ? [[start.lat, start.lng] as [number, number]] : []), ...points.map((p) => [p.lat, p.lng] as [number, number])]);
    if (me && me.accuracy > 500) bounds.extend(L.latLng(me.lat, me.lng).toBounds(me.accuracy * 2));
    map.map.fitBounds(bounds, { paddingTopLeft: still ? [56, 46] : [64, 60], paddingBottomRight: still ? [56, 38] : [64, 44], maxZoom: 16, animate: !matchMedia("(prefers-reduced-motion: reduce)").matches });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `shape` résume les entrées
  }, [map, shape]);

  // Leaflet pose ses propres classes sur son bloc : les nôtres, qui changent, restent sur le bloc parent.
  return <div role="group" aria-label={label} className={`relative isolate bg-[#eceff3] ${picking ? "picking" : ""} ${className}`}><div ref={box} className="absolute inset-0" /></div>;
}
