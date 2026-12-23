import { normalize } from "@/lib/text";
import { distanceKm, type LatLng } from "./geo";
import osm from "./places.json";

interface Place { name: string; label: string; keys: string[]; at: LatLng; isCity: boolean; city: string; fuzzy: boolean }

/** Noms d'usage qui couvrent plusieurs quartiers, ou absents d'OpenStreetMap. */
const USUAL: [name: string, lat: number, lng: number, aliases?: string[]][] = [
  ["Plateau", 13.5219, 2.099], ["Yantala", 13.5295, 2.0855], ["Grand Marché", 13.5128, 2.1188], ["Wadata", 13.5139, 2.1475, ["ouadata"]], ["Lazaret", 13.5552, 2.1185],
  ["Rive droite", 13.496, 2.099, ["harobanda"]], ["Francophonie", 13.572, 2.1056], ["Talladjé", 13.499, 2.158], ["Banifandou", 13.5389, 2.1387], ["Koira Kano", 13.5357, 2.0695, ["kouara kano"]],
  ["Kalley", 13.527, 2.11, ["kalleye"]], ["Boukoki", 13.5299, 2.1209], ["Saga", 13.4684, 2.1395], ["Dan Zama Koira", 13.5758, 2.1256, ["danzama"]], ["Koubia", 13.5503, 2.0533], ["Tchangarey", 13.5923, 2.1033], ["Gaweye", 13.4932, 2.1056],
];
const CITY_ALIASES: Record<string, string[]> = { Zinder: ["damagaram"], "Birni N'Konni": ["konni", "birni nkonni"], Dogondoutchi: ["doutchi"] };

/** Villes et quartiers du Niger relevés dans OpenStreetMap le 21 décembre 2026 (© les contributeurs d'OpenStreetMap, ODbL). */
const PLACES: Place[] = USUAL.map(([name, lat, lng, aliases = []]) => ({ name, label: `${name}, Niamey`, keys: [name, ...aliases].map(normalize), at: { lat, lng }, isCity: false, city: "Niamey", fuzzy: true }));
for (const [name, lat, lng, city] of osm as [string, number, number, string][]) {
  const key = normalize(name), at = { lat, lng };
  if (PLACES.some((p) => p.keys[0] === key && distanceKm(p.at, at) < 6)) continue;
  // Un même nom existe dans plusieurs villes : hors de Niamey, la ville fait partie du nom.
  const label = city ? `${name}, ${city}` : name;
  PLACES.push({ name: city && city !== "Niamey" ? label : name, label, keys: [key, ...(CITY_ALIASES[name] ?? [])], at, isCity: !city, city: city || name, fuzzy: city === "Niamey" || !city });
}

const editDistance = (a: string, b: string) => {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1]! + 1, row[j]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length]!;
};

/** Reconnaît un quartier ou une ville dans une saisie libre. Le quartier l'emporte sur la ville, le nom le plus précis sur le plus court. */
export function findPlace(text: string): { name: string; at: LatLng } | null {
  const t = ` ${normalize(text).split(/[^a-z0-9']+/).join(" ")} `, words = t.trim().split(" ");
  const size = (p: Place) => Math.max(0, ...p.keys.filter((k) => t.includes(` ${k.replace(/[^a-z0-9']+/g, " ")} `)).map((k) => k.length));
  const hits = PLACES.map((p) => ({ p, n: size(p) })).filter((h) => h.n);
  if (!hits.some((h) => !h.p.isCity)) {
    const known = new Set(hits.flatMap((h) => h.p.keys)), left = words.filter((w) => w.length >= 5 && !known.has(w));
    for (const p of PLACES) if (p.fuzzy && p.keys.some((k) => k.length >= 5 && !k.includes(" ") && left.some((w) => editDistance(w, k) <= 1))) hits.push({ p, n: 1 });
  }
  const named = hits.find((h) => h.p.isCity)?.p.name ?? "Niamey";
  const best = hits.sort((a, b) => Number(a.p.isCity) - Number(b.p.isCity) || b.n - a.n || Number(b.p.city === named) - Number(a.p.city === named))[0]?.p;
  return best ? { name: best.name, at: best.at } : null;
}

const near = (at: LatLng): Place | null => {
  const ranked = PLACES.map((p) => ({ p, km: distanceKm(at, p.at) })).sort((a, b) => a.km - b.km);
  return (ranked.find((x) => !x.p.isCity && x.km <= 3) ?? ranked.find((x) => x.p.isCity && x.km <= 25))?.p ?? null;
};
/** Situe une position : quartier à moins de 3 km, sinon ville à moins de 25 km, sinon rien. */
export const placeNear = (at: LatLng) => near(at)?.name ?? null;
/** Le même lieu, avec sa ville. */
export const placeLabel = (at: LatLng) => near(at)?.label ?? null;
export const placeByName = (name: string) => PLACES.find((p) => p.name === name)?.at ?? null;
