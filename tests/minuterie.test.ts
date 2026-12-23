import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authenticate, type Staff } from "@/server/auth/staff";
import { createCompany } from "@/server/companies/service";
import { asSystem, closeDb } from "@/server/db";
import { DEMO_PASSWORD } from "@/server/db/seed/data";
import { setReportSettings } from "@/server/reports/service";
import { tick } from "@/server/scheduler";

const reportsOf = (slug: string) => asSystem((tx) => tx.query<{ kind: string; from: Date; emailed: boolean }>(
  `select r.kind, r.period_start as "from", r.emailed_at is not null as emailed from company_reports r join companies c on c.id=r.company_id where c.slug=$1 order by r.period_start`, [slug]));

describe("minuterie", () => {
  let platform: Staff;
  beforeAll(async () => {
    platform = (await authenticate("admin@demo.local", DEMO_PASSWORD)).staff;
    const daily = await createCompany(platform, { name: "Rapport Quotidien" });
    const weekly = await createCompany(platform, { name: "Rapport Hebdo" });
    await setReportSettings(platform, daily.slug, { frequency: "daily", email: "jour@exemple.ne", phone: "" });
    await setReportSettings(platform, weekly.slug, { frequency: "weekly", email: "", phone: "" });
    process.env.SMTP_HOST = "json";
  });
  afterAll(() => { delete process.env.SMTP_HOST; return closeDb(); });

  it("produit le rapport de la veille à partir de 8 h, une seule fois", async () => {
    expect((await tick(new Date("2026-12-22T06:00:00Z"))).reports).toBe(0); // 7 h à Niamey
    expect((await tick(new Date("2026-12-22T08:00:00Z"))).reports).toBe(1); // 9 h
    expect((await tick(new Date("2026-12-22T09:00:00Z"))).reports).toBe(0);
    const [r] = await reportsOf("rapport-quotidien");
    expect(r).toEqual({ kind: "daily", from: new Date("2026-12-20T23:00:00Z"), emailed: true });
  });

  it("produit le rapport de la semaine passée le lundi seulement", async () => {
    expect((await tick(new Date("2026-12-28T08:00:00Z"))).reports).toBe(2); // lundi : la veille + la semaine
    expect((await tick(new Date("2026-12-29T08:00:00Z"))).reports).toBe(1); // mardi : la veille seulement
    const weekly = await reportsOf("rapport-hebdo");
    expect(weekly).toEqual([{ kind: "weekly", from: new Date("2026-12-20T23:00:00Z"), emailed: false }]);
  });
});
