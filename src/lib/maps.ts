/** Lien d'itinéraire. Les coordonnées du point ne partent vers un tiers que si l'utilisateur ouvre le lien. */
export const directionsUrl = (p: { lat: number; lng: number }) =>
  process.env.NEXT_PUBLIC_DIRECTIONS_PROVIDER === "google"
    ? `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`
    : `https://www.openstreetmap.org/directions?to=${p.lat}%2C${p.lng}`;

/** Jusqu'à cette distance, un point est « proche » (vert). Au-delà, « loin » (rouge). */
export const NEAR_KM = 5;

/** Adresse lisible : les éléments absents de la source ne laissent pas de virgule vide. */
export const addressOf = (p: { address: string; district: string; city: string }) => [p.address, p.district, p.city].filter(Boolean).join(", ");
