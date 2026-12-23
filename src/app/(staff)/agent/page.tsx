import { CalendarDays, ChartPie, CircleCheck, Clock, ScanLine, Search, Timer, UsersRound } from "lucide-react";
import Link from "next/link";
import { AutoRefresh } from "@/components/staff/auto-refresh";
import { CaseTable } from "@/components/staff/case-table";
import { Donut } from "@/components/staff/charts";
import { StatCard } from "@/components/staff/figures";
import { LookupBox } from "@/components/staff/lookup-box";
import { PageHead } from "@/components/staff/page-head";
import { duration, longDate, percent } from "@/lib/format";
import { getKpis } from "@/server/analytics/service";
import { requireStaffPage } from "@/server/auth/staff";
import { listCases } from "@/server/cases/staff";
import { config } from "@/server/config";

export const metadata = { title: "Dashboard agent" };

export default async function Page() {
  const staff = await requireStaffPage(["agent", "supervisor", "admin"], "/agent");
  const queue = await listCases(staff, { status: "open", limit: 12 });
  const k = await getKpis(staff);
  return (
    <>
      <AutoRefresh seconds={20} />
      <PageHead title={staff.role === "admin" ? "Espace administration" : "Espace conseiller"} aside={<p className="flex items-center gap-2 rounded-full bg-surface px-4 py-2 text-[15px] font-medium shadow-card"><CalendarDays aria-hidden className="size-4.5 text-brand" />{longDate(new Date())}</p>}>{staff.pointName ?? "Tous les points de service"}</PageHead>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 2xl:grid-cols-4 min-[1150px]:grid-cols-4">
        <StatCard icon={UsersRound} hue="red" label="En attente" value={k.waiting} note="à prendre en charge" testId="kpi-waiting" />
        <StatCard icon={Clock} hue="blue" label="En cours" value={k.inProgress} note="dossiers suivis" testId="kpi-progress" />
        <StatCard icon={CircleCheck} hue="green" label="Terminés" value={k.closed} note={`30 jours, ${percent(k.resolutionRate.value)} résolus`} testId="kpi-closed" />
        <StatCard icon={Timer} hue="violet" label="Temps moyen" value={duration(k.handlingTime.value)} note={`par dossier, après ${duration(k.waitTime.value)} d'attente`} />
      </div>
      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[21rem_minmax(0,1fr)] xl:grid-rows-[auto_1fr]">
        <section className="card p-5"><h2 className="flex items-center gap-2 text-lg font-bold"><ScanLine aria-hidden className="size-5 text-brand" />Un client se présente</h2><LookupBox compact /></section>
        <section className="min-w-0 xl:col-start-2 xl:row-span-2 xl:row-start-1">
          <CaseTable cases={queue} now={new Date()} compact showPoint={staff.role === "admin"} head={
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5">
              <h2 className="text-lg font-bold">Liste des dossiers</h2>
              <form action="/agent/dossiers" role="search" className="relative min-w-0 max-sm:order-last max-sm:w-full sm:ml-auto sm:max-w-72 sm:flex-1">
                <label htmlFor="q" className="sr-only">Rechercher un dossier</label>
                <Search aria-hidden className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-muted" />
                <input id="q" name="q" type="search" maxLength={100} placeholder="Rechercher un dossier" className="field pl-10" />
              </form>
              <Link href="/agent/dossiers" className="btn btn-line">Tous</Link>
            </div>} />
        </section>
        <section className="card p-5">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-bold"><ChartPie aria-hidden className="size-5 text-brand" />Demandes par catégorie</h2>
          <Donut items={k.byService} caption="Répartition des dossiers par catégorie sur 30 jours" />
          <p className="mt-4 border-t border-line pt-3 text-[13px] text-muted">Sur 30 jours.{config.demoMode && " Chiffres issus de données fictives et de vos essais."}</p>
        </section>
      </div>
    </>
  );
}
