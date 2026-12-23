export interface LatLng { lat: number; lng: number }

export function distanceKm(a: LatLng, b: LatLng) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2
    + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(h));
}

/** Estimation grossière (détour ×1,3) : aucun trafic, aucun itinéraire réel. Toujours affichée comme telle. */
export function estimateMinutes(km: number) {
  const road = km * 1.3;
  return { walk: Math.max(1, Math.round((road / 4.5) * 60)), drive: Math.max(1, Math.round((road / 22) * 60) + 2) };
}
