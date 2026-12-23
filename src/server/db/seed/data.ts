import type { PointView } from "../../locations/service";
import type { DomainCode } from "../../workflow/definitions";

export const CATALOG: [DomainCode, string, string][] = [
  ["sim_identification", "Identification SIM", "Rajistar katin SIM"],
  ["sim_lost", "SIM perdue, volée ou bloquée", "SIM ya ɓace ko an kulle"],
  ["airtel_money", "Airtel Money", "Airtel Money"],
  ["bundles_recharge", "Forfaits et recharges", "Kunshi da saka kati"],
  ["esim", "eSIM", "eSIM"],
  ["connectivity", "Réseau et Internet", "Sadarwa da intanet"],
  ["products_info", "Produits et services", "Kayayyaki da hidimomi"],
  ["other", "Autre demande", "Wata buƙata"],
];

type Hours = { days: number[]; opens: string; closes: string }[];
const WEEK: Hours = [{ days: [1, 2, 3, 4, 5], opens: "08:00", closes: "18:00" }, { days: [6], opens: "09:00", closes: "13:00" }];
const SPLIT: Hours = [{ days: [1, 2, 3, 4, 5], opens: "08:00", closes: "12:30" }, { days: [1, 2, 3, 4, 5], opens: "15:00", closes: "18:30" }, { days: [6], opens: "09:00", closes: "13:00" }];
const LONG: Hours = [{ days: [1, 2, 3, 4, 5, 6, 7], opens: "08:00", closes: "21:00" }];

export interface SeedPoint {
  code: string; name: string; kind: PointView["kind"]; confirmed: boolean; city: string; district: string; address: string; lat: number; lng: number;
  status: "verified" | "unverified" | "unknown"; verifiedDaysAgo: number | null; hours: Hours; services: DomainCode[];
  phone?: string; source?: string; usualCloses?: string;
  exception?: { inDays: number; reason: string; confirmed: boolean };
}
const ALL: DomainCode[] = ["sim_identification", "sim_lost", "airtel_money", "bundles_recharge", "esim", "connectivity", "products_info", "other"];

/** Points INVENTÉS. Les quartiers existent, les adresses non : aucun ne correspond à une agence réelle. */
export const POINTS: SeedPoint[] = [
  { code: "DEMO-PLT", name: "Agence Démo Plateau", kind: "agence", confirmed: true, city: "Niamey", district: "Plateau", address: "Avenue fictive 12", lat: 13.5192, lng: 2.1012, status: "verified", verifiedDaysAgo: 6, hours: LONG, services: ALL },
  { code: "DEMO-GMA", name: "Agence Démo Grand Marché", kind: "agence", confirmed: true, city: "Niamey", district: "Grand Marché", address: "Rue fictive 4", lat: 13.5119, lng: 2.1197, status: "verified", verifiedDaysAgo: 14, hours: WEEK, services: ["sim_identification", "sim_lost", "airtel_money", "bundles_recharge", "connectivity", "products_info", "other"], exception: { inDays: 3, reason: "Inventaire", confirmed: true } },
  { code: "DEMO-LAZ", name: "Agence Démo Lazaret", kind: "agence", confirmed: true, city: "Niamey", district: "Lazaret", address: "Boulevard fictif 88", lat: 13.5541, lng: 2.1204, status: "verified", verifiedDaysAgo: 140, hours: WEEK, services: ALL },
  { code: "DEMO-YAN", name: "Point agréé Démo Yantala", kind: "point_agree", confirmed: true, city: "Niamey", district: "Yantala", address: "Carrefour fictif, lot 7", lat: 13.5301, lng: 2.0861, status: "verified", verifiedDaysAgo: 21, hours: SPLIT, services: ["sim_identification", "sim_lost", "bundles_recharge", "connectivity", "other"], exception: { inDays: 1, reason: "Fermeture signalée par un client", confirmed: false } },
  { code: "DEMO-WAD", name: "Point agréé Démo Wadata", kind: "point_agree", confirmed: true, city: "Niamey", district: "Wadata", address: "Allée fictive 3", lat: 13.5151, lng: 2.1453, status: "unverified", verifiedDaysAgo: null, hours: SPLIT, services: ["sim_identification", "sim_lost", "airtel_money", "bundles_recharge", "other"] },
  { code: "DEMO-RDR", name: "Point agréé Démo Rive droite", kind: "point_agree", confirmed: true, city: "Niamey", district: "Rive droite", address: "Route fictive 21", lat: 13.4957, lng: 2.0978, status: "unknown", verifiedDaysAgo: null, hours: [], services: ["sim_identification", "sim_lost", "airtel_money", "other"] },
  { code: "DEMO-RV1", name: "Boutique Démo Francophonie", kind: "revendeur", confirmed: false, city: "Niamey", district: "Francophonie", address: "Étal fictif 5", lat: 13.5711, lng: 2.1049, status: "unknown", verifiedDaysAgo: null, hours: [], services: ["bundles_recharge"] },
  { code: "DEMO-RV2", name: "Kiosque Démo Talladjé", kind: "revendeur", confirmed: false, city: "Niamey", district: "Talladjé", address: "Étal fictif 19", lat: 13.4994, lng: 2.1573, status: "unverified", verifiedDaysAgo: null, hours: LONG, services: ["bundles_recharge"] },
  { code: "DEMO-MRD", name: "Agence Démo Maradi", kind: "agence", confirmed: true, city: "Maradi", district: "Centre", address: "Avenue fictive 2", lat: 13.4995, lng: 7.1025, status: "verified", verifiedDaysAgo: 30, hours: WEEK, services: ALL },
  { code: "DEMO-ZND", name: "Agence Démo Zinder", kind: "agence", confirmed: true, city: "Zinder", district: "Centre", address: "Avenue fictive 9", lat: 13.8069, lng: 8.9874, status: "verified", verifiedDaysAgo: 45, hours: SPLIT, services: ALL },
];

/** Identifiants publics de démonstration. Créés uniquement quand DEMO_MODE est actif. */
export const DEMO_PASSWORD = "Demo-Assist-2026";
export const DEMO_USERS: { email: string; name: string; role: "agent" | "supervisor" | "admin"; point: string | null; note: string }[] = [
  { email: "agent.plateau@demo.local", name: "Agent Plateau 1 (fictif)", role: "agent", point: "DEMO-PLT", note: "Dossiers de l'Agence Démo Plateau" },
  { email: "agent2.plateau@demo.local", name: "Agent Plateau 2 (fictif)", role: "agent", point: "DEMO-PLT", note: "Même agence : prise en charge entre collègues" },
  { email: "superviseur.plateau@demo.local", name: "Superviseur Plateau (fictif)", role: "supervisor", point: "DEMO-PLT", note: "Peut reprendre un dossier, voit le journal de son agence" },
  { email: "agent.marche@demo.local", name: "Agent Grand Marché (fictif)", role: "agent", point: "DEMO-GMA", note: "Autre agence : ne voit pas les dossiers du Plateau" },
  { email: "agent.yantala@demo.local", name: "Agent Yantala (fictif)", role: "agent", point: "DEMO-YAN", note: "Point agréé Démo Yantala" },
  { email: "admin@demo.local", name: "Administration (fictif)", role: "admin", point: null, note: "Consulte tous les dossiers, gère les points et les documents" },
];
