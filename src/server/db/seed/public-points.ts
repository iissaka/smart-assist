import type { SeedPoint } from "./data";

const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const osm = (ref: string) => `OpenStreetMap, ${ref}, relevé le 21 décembre 2026. À confirmer par Airtel.`;

/**
 * Points Airtel réels, relevés dans OpenStreetMap (© les contributeurs d'OpenStreetMap, licence ODbL).
 * Rien n'est complété : un horaire, une adresse ou un service absent de la source reste « à confirmer ».
 * Fermeture habituelle à 20 h : indiquée par l'équipe pour la plupart des points, à ajuster point par point dans l'administration.
 * Les kiosques, antennes et revendeurs de la source sont écartés : ils ne peuvent pas traiter une demande d'identification.
 */
const base: Pick<SeedPoint, "kind" | "confirmed" | "verifiedDaysAgo" | "services" | "status" | "hours" | "usualCloses"> = { kind: "agence", confirmed: false, verifiedDaysAgo: null, services: [], status: "unknown", hours: [], usualCloses: "20:00" };
export const PUBLIC_POINTS: SeedPoint[] = [
  { ...base, code: "NIA-KATAKO", name: "Agence Airtel Katako", city: "Niamey", district: "Kalley", address: "Boulevard de l'Indépendance", lat: 13.5222867, lng: 2.1150506, status: "unverified",
    hours: [{ days: EVERY_DAY, opens: "08:30", closes: "12:30" }, { days: EVERY_DAY, opens: "15:30", closes: "20:00" }], source: osm("nœud 10031365338") },
  { ...base, code: "NIA-SIEGE", name: "Airtel Niger, siège", city: "Niamey", district: "Zone industrielle", address: "Route de l'Aéroport", lat: 13.4907432, lng: 2.1447889, phone: "+227 96 79 99 99", source: osm("nœud 4402185691") },
  { ...base, code: "DOSSO", name: "Agence Airtel Dosso", city: "Dosso", district: "", address: "", lat: 13.0452107, lng: 3.1924765, source: osm("chemin 316354002") },
  { ...base, code: "TAHOUA", name: "Agence Airtel Tahoua", city: "Tahoua", district: "", address: "Avenue Mamadou Tandja", lat: 14.8916993, lng: 5.27009, source: osm("nœud 5059145622") },
  { ...base, code: "MARADI", name: "Airtel Niger, Maradi", city: "Maradi", district: "", address: "Avenue Seyni Kountché", lat: 13.4942569, lng: 7.1100402, source: osm("nœud 3900153011") },
  { ...base, code: "ZINDER", name: "Airtel Zinder", city: "Zinder", district: "Galadima", address: "Route de l'Aéroport", lat: 13.806912, lng: 8.986526, source: osm("nœud 2451952421") },
  { ...base, code: "AGADEZ", name: "Airtel Agadez", city: "Agadez", district: "", address: "Route de l'Aéroport", lat: 16.9711501, lng: 7.9878883, source: osm("nœud 4420626638") },
  { ...base, code: "TILLABERI", name: "Airtel Tillabéri", city: "Tillabéri", district: "Gandatché", address: "Route nationale 1", lat: 14.2034944, lng: 1.4517358, source: osm("nœud 4397522897") },
];
