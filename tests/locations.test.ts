import { describe, expect, it } from "vitest";
import { distanceKm } from "@/server/locations/geo";
import { findPlace, placeByName, placeLabel } from "@/server/locations/places";
import { viewHours, type HoursInput } from "@/server/locations/hours";

// Jeudi 17 décembre 2026 ; Niamey = UTC+1
const at = (utc: string) => new Date(`2026-12-17T${utc}:00Z`);
const base: HoursInput = {
  status: "verified", verifiedAt: "2026-12-10", exceptions: [],
  ranges: [{ weekday: 4, opens: "08:00", closes: "12:30" }, { weekday: 4, opens: "15:00", closes: "18:30" }, { weekday: 6, opens: "09:00", closes: "13:00" }],
};

describe("horaires", () => {
  it("tient compte du fuseau local et de la pause", () => {
    expect(viewHours(base, at("07:30"))).toMatchObject({ state: "open", until: "12:30" });
    expect(viewHours(base, at("12:00"))).toMatchObject({ state: "closed", next: { opens: "15:00", isToday: true } });
    expect(viewHours(base, at("18:00"))).toMatchObject({ state: "closed", next: { weekday: 6, opens: "09:00", isToday: false } });
  });
  it("ne prétend jamais connaître un horaire inconnu", () => {
    expect(viewHours({ ...base, status: "unknown" }, at("09:00"))).toMatchObject({ state: "unknown", reliability: "unknown", next: null });
    expect(viewHours({ ...base, ranges: [] }, at("09:00")).state).toBe("unknown");
  });
  it("signale les données anciennes et non vérifiées", () => {
    expect(viewHours({ ...base, verifiedAt: "2026-07-01" }, at("09:00")).reliability).toBe("stale");
    expect(viewHours({ ...base, status: "unverified", verifiedAt: null }, at("09:00")).reliability).toBe("unverified");
  });
  it("distingue fermeture confirmée et non confirmée", () => {
    const ex = { date: "2026-12-17", isClosed: true, opens: null, closes: null, reason: "", isConfirmed: true };
    expect(viewHours({ ...base, exceptions: [ex] }, at("09:00")).state).toBe("closed");
    expect(viewHours({ ...base, exceptions: [{ ...ex, isConfirmed: false }] }, at("09:00"))).toMatchObject({ state: "unknown", unconfirmedClosure: true });
  });
});

describe("proximité", () => {
  it("calcule une distance plausible", () => expect(distanceKm({ lat: 13.5127, lng: 2.1126 }, { lat: 13.5, lng: 7.1017 })).toBeCloseTo(539, -1));
  it("reconnaît un quartier malgré une faute, et le préfère à la ville", () => {
    expect(findPlace("je suis à yentala, Niamey")?.name).toBe("Yantala");
    expect(findPlace("Harobanda")?.name).toBe("Rive droite");
    expect(findPlace("Tombouctou")).toBeNull();
    expect(findPlace("j'habite Boukoki 2")?.name).toBe("Boukoki 2");
  });
  it("distingue les quartiers de même nom selon la ville citée", () => {
    expect(findPlace("Wadata")?.name).toBe("Wadata");
    const tahoua = findPlace("quartier Wadata à Tahoua")!;
    expect(tahoua.name).toBe("Wadata, Tahoua");
    expect(placeByName(tahoua.name)).toEqual(tahoua.at);
    expect(placeLabel({ lat: 13.5219, lng: 2.099 })).toBe("Plateau, Niamey");
    expect(placeLabel({ lat: 48.85, lng: 2.35 })).toBeNull();
  });
});
