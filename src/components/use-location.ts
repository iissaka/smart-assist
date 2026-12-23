"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { distanceKm } from "@/server/locations/geo";

export interface Fix { lat: number; lng: number; accuracy: number; manual?: boolean }
export type GeoProblem = "denied" | "unavailable" | "insecure" | "unsupported";
export interface Location { fix: Fix | null; status: "idle" | "waiting" | "on" | GeoProblem; start: () => void; place: (at: { lat: number; lng: number }) => void }

/**
 * Position réelle du client, en direct. L'autorisation est celle du navigateur ; la position reste dans la page et suit la personne.
 * Une première estimation rapide s'affiche, puis le GPS l'affine. Le client peut la corriger sur la carte.
 */
export function useLocation(enabled = true): Location {
  const [fix, setFix] = useState<Fix | null>(null);
  const [status, setStatus] = useState<Location["status"]>("idle");
  const watch = useRef<number | null>(null);
  const last = useRef<(Fix & { at: number }) | null>(null);

  const stop = () => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
  };
  const start = useCallback(() => {
    if (!window.isSecureContext) return setStatus("insecure");
    if (!navigator.geolocation) return setStatus("unsupported");
    stop();
    last.current = null;
    setStatus("waiting");
    const accept = (pos: GeolocationPosition) => {
      const next = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.max(1, Math.round(pos.coords.accuracy)), at: Date.now() };
      const cur = last.current;
      if (cur?.manual) return;
      // Une mesure nettement moins précise ne remplace pas une bonne mesure récente ; un tremblement de quelques mètres non plus.
      if (cur && next.accuracy > cur.accuracy * 1.5 && next.at - cur.at < 60_000) return;
      if (cur && distanceKm(cur, next) < 0.008 && next.accuracy > cur.accuracy * 0.8) return;
      last.current = next;
      setFix({ lat: next.lat, lng: next.lng, accuracy: next.accuracy });
      setStatus("on");
    };
    const refuse = (e: GeolocationPositionError) => {
      if (last.current) return;
      if (e.code === e.PERMISSION_DENIED) { stop(); setStatus("denied"); } else if (e.code === e.POSITION_UNAVAILABLE) setStatus("unavailable");
    };
    navigator.geolocation.getCurrentPosition(accept, refuse, { enableHighAccuracy: false, timeout: 12_000, maximumAge: 120_000 });
    watch.current = navigator.geolocation.watchPosition(accept, (e) => { refuse(e); if (e.code === e.TIMEOUT && !last.current) setStatus("unavailable"); }, { enableHighAccuracy: true, timeout: 25_000, maximumAge: 5_000 });
  }, []);
  const place = useCallback((at: { lat: number; lng: number }) => {
    stop();
    const manual = { ...at, accuracy: 30, manual: true };
    last.current = { ...manual, at: Date.now() };
    setFix(manual);
    setStatus("on");
  }, []);

  useEffect(() => {
    // Demandée dès l'ouverture : se situer est la première chose que l'application fait pour le client.
    if (!enabled) return;
    const t = setTimeout(start, 0);
    return () => { clearTimeout(t); stop(); };
  }, [start, enabled]);
  return { fix, status, start, place };
}
