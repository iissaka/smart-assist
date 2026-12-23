import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authenticate, type Staff } from "@/server/auth/staff";
import { addPayment, billingOverview, companyBilling, listPlans, savePlan, statusOf, subscribe, suspendExpired } from "@/server/billing/service";
import { AIRTEL, createCompany, setActive } from "@/server/companies/service";
import { asSystem, closeDb } from "@/server/db";
import { DEMO_PASSWORD } from "@/server/db/seed/data";
import { addDays, localDate } from "@/server/time";

const activeOf = async (slug: string) =>
  (await asSystem((tx) => tx.query<{ is_active: boolean; suspended_by: string | null }>("select is_active, suspended_by from companies where slug=$1", [slug])))[0]!;

describe("abonnements", () => {
  let platform: Staff, agent: Staff;
  const plan = async (name: string) => (await listPlans(platform)).find((p) => p.name === name)!;
  const install = async (name: string) => (await createCompany(platform, { name })).slug;

  beforeAll(async () => {
    platform = (await authenticate("admin@demo.local", DEMO_PASSWORD)).staff;
    agent = (await authenticate("agent.plateau@demo.local", DEMO_PASSWORD)).staff;
  });
  afterAll(() => closeDb());

  it("calcule le statut d'après la date de fin", () => {
    const today = "2026-12-24";
    expect(statusOf(null, today)).toBe("none");
    expect(statusOf({ endsOn: addDays(today, 8), trial: false }, today)).toBe("active");
    expect(statusOf({ endsOn: addDays(today, 7), trial: false }, today)).toBe("ending");
    expect(statusOf({ endsOn: today, trial: false }, today)).toBe("ending");
    expect(statusOf({ endsOn: addDays(today, -1), trial: false }, today)).toBe("expired");
    expect(statusOf({ endsOn: addDays(today, 10), trial: true }, today)).toBe("trial");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(localDate(new Date("2026-12-23T23:30:00Z"))).toBe("2026-12-24"); // Niamey : UTC+1
  });

  it("propose trois formules, modifiables par l'administration générale seulement", async () => {
    const plans = await listPlans(platform);
    expect(plans.map((p) => [p.name, p.days, p.price, p.trial])).toEqual([
      ["Essai", 14, 0, true], ["Mensuel", 30, null, false], ["Annuel", 365, null, false]]);
    const monthly = await savePlan(platform, { ...plans[1]!, price: 25000 });
    expect(monthly.price).toBe(25000);
    await expect(listPlans(agent)).rejects.toThrow(/administration générale/);
    await expect(savePlan(agent, { ...plans[1]!, price: 1 })).rejects.toThrow(/administration générale/);
  });

  it("souscrit, renouvelle à la suite et compte les paiements du mois", async () => {
    const slug = await install("Pharmacie Test");
    const sub = await subscribe(platform, slug, { planId: (await plan("Mensuel")).id, startsOn: "2026-12-24" });
    expect([sub.startsOn, sub.endsOn, sub.planName, sub.price]).toEqual(["2026-12-24", "2027-01-22", "Mensuel", 25000]);
    const next = await subscribe(platform, slug, { planId: (await plan("Mensuel")).id }, "2027-01-10");
    expect([next.startsOn, next.endsOn]).toEqual(["2027-01-23", "2027-02-21"]);
    await addPayment(platform, slug, { amount: 25000, method: "airtel_money", reference: "TX-1", paidOn: "2026-12-24" });
    const view = await companyBilling(platform, slug, "2026-12-26");
    expect(view.status).toBe("active");
    expect(view.current?.endsOn).toBe("2027-02-21");
    expect(view.payments.map((p) => [p.amount, p.method])).toEqual([[25000, "airtel_money"]]);
    const all = await billingOverview(platform, "2026-12-26");
    expect(all.revenueMonth).toBe(25000);
    expect(all.rows.find((r) => r.slug === slug)?.status).toBe("active");
    await expect(subscribe(agent, slug, { planId: sub.planId! })).rejects.toThrow(/administration générale/);
    await expect(addPayment(platform, slug, { amount: -5, method: "especes", reference: "", paidOn: "2026-12-24" })).rejects.toThrow();
  });

  it("suspend 7 jours après la fin, jamais Airtel ni une entreprise sans abonnement, et réactive au renouvellement", async () => {
    const late = await install("Garage Test");
    const manual = await install("Atelier Test");
    const never = await install("Boutique Sans Abonnement");
    for (const slug of [late, manual]) await subscribe(platform, slug, { planId: (await plan("Essai")).id, startsOn: "2026-11-01" }); // fin le 14 novembre
    await asSystem((tx) => tx.query("insert into subscriptions (company_id, plan_id, plan_name, price, trial, starts_on, ends_on) select $1, id, name, price, trial, '2026-11-01', '2026-11-14' from plans where name='Essai'", [AIRTEL]));

    await suspendExpired("2026-11-21");
    expect((await activeOf(late)).is_active).toBe(true); // fin + 7 : encore en ligne
    await setActive(platform, manual, false); // suspendu à la main avant l'échéance
    expect(await suspendExpired("2026-11-22")).toBe(1);
    expect(await activeOf(late)).toEqual({ is_active: false, suspended_by: "subscription" });
    expect((await activeOf(never)).is_active).toBe(true);
    expect((await activeOf("airtel")).is_active).toBe(true);
    expect((await companyBilling(platform, late, "2026-11-22")).status).toBe("expired");

    const renewed = await subscribe(platform, late, { planId: (await plan("Mensuel")).id }, "2026-12-01");
    expect(renewed.startsOn).toBe("2026-12-01");
    expect(await activeOf(late)).toEqual({ is_active: true, suspended_by: null });
    await subscribe(platform, manual, { planId: (await plan("Mensuel")).id }, "2026-12-01");
    expect(await activeOf(manual)).toEqual({ is_active: false, suspended_by: "manual" });
  });
});
