import Link from "next/link";
import { BarList, DailyChart } from "@/components/staff/charts";
import { Figure, Figures, sample } from "@/components/staff/figures";
import { PageHead } from "@/components/staff/page-head";
import { Notice } from "@/components/ui";
import { duration, percent } from "@/lib/format";
import { getKpis, type OriginFilter } from "@/server/analytics/service";
import { requireStaffPage } from "@/server/auth/staff";
import { config } from "@/server/config";
import { listPoints } from "@/server/locations/service";
import { uuid } from "@/server/http";

export const metadata = { title: "Indicateurs de performance" };
const ORIGINS: [OriginFilter, string][] = config.demoMode
  ? [["all", "Tout"], ["seed", "Jeu fictif livré"], ["demo_live", "Vos essais"]]
  : [["real", "Mesures réelles"]];
const DAYS = [7, 30, 90];

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const staff = await requireStaffPage(undefined, "/indicateurs");
  const p = await searchParams;
  const origin = ORIGINS.find(([o]) => o === p.source)?.[0] ?? ORIGINS[0]![0];
  const days = DAYS.includes(Number(p.jours)) ? Number(p.jours) : 30;
  const pointId = staff.role === "admin" && uuid.safeParse(p.point).success ? p.point! : null;
  const k = await getKpis(staff, { origin, days, pointId });
  const points = staff.role === "admin" ? (await listPoints()).filter((x) => x.acceptsCases) : [];
  const fictional = origin !== "real";
  const row = (o: "prepared" | "walk_in") => k.byOrigin.find((x) => x.origin === o);

  return (
    <>
      <PageHead title="Indicateurs de performance">{staff.role === "admin" ? "Tous les points de service. Agrégats seulement, sans contenu de dossier." : staff.pointName}</PageHead>
      <form className="mb-4 flex flex-wrap items-end gap-3">
        {ORIGINS.length > 1 && <div><label htmlFor="source" className="mb-1 block text-sm font-semibold">Données</label><select id="source" name="source" defaultValue={origin} className="field">{ORIGINS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>}
        <div><label htmlFor="jours" className="mb-1 block text-sm font-semibold">Période</label><select id="jours" name="jours" defaultValue={days} className="field">{DAYS.map((d) => <option key={d} value={d}>{d} jours</option>)}</select></div>
        {points.length > 0 && <div><label htmlFor="point" className="mb-1 block text-sm font-semibold">Point de service</label><select id="point" name="point" defaultValue={pointId ?? ""} className="field"><option value="">Tous</option>{points.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>}
        <button className="btn btn-soft">Afficher</button>
      </form>
      {fictional && (
        <div className="mb-5"><Notice tone="warn"><strong>Données fictives.</strong> Ces chiffres montrent le fonctionnement du tableau, pas un gain obtenu. Sur la période : {k.origins.seed} dossiers du jeu livré, {k.origins.demoLive} issus de vos essais, {k.origins.real} réels.</Notice></div>
      )}

      <h2 className="mb-2 text-xl font-bold">Temps</h2>
      <Figures>
        <Figure label="Arrivée → traitement" value={duration(k.waitTime.value)} note={sample(k.waitTime)} />
        <Figure label="Traitement" value={duration(k.handlingTime.value)} note={sample(k.handlingTime)} />
        <Figure label="Informations redemandées" value={duration(k.recollectTime.value)} note={sample(k.recollectTime)} />
        <Figure label="Premier message → clôture" value={duration(k.journeyTime.value)} note={sample(k.journeyTime)} />
      </Figures>
      <h2 className="mb-2 mt-6 text-xl font-bold">Qualité</h2>
      <Figures>
        <Figure label="Dossiers préparés" value={percent(k.preparedRate.value)} note={sample(k.preparedRate, "visite")} />
        <Figure label="Dossiers retrouvés" value={percent(k.lookupRate.value)} note={sample(k.lookupRate, "recherche")} />
        <Figure label="Résolution" value={percent(k.resolutionRate.value)} note={sample(k.resolutionRate, "visite")} />
        <Figure label="Premier contact" value={percent(k.firstContactRate.value)} note={sample(k.firstContactRate, "visite")} />
        <Figure label="Transfert vers un agent" value={percent(k.transferRate.value)} note={sample(k.transferRate, "conversation")} />
        <Figure label="Satisfaction" value={k.satisfaction.value === null ? "—" : `${k.satisfaction.value.toFixed(1).replace(".", ",")} / 5`} note={sample(k.satisfaction, "avis").replace("aviss", "avis")} />
      </Figures>

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-2">
        <section className="card p-5"><h2 className="mb-2 text-xl font-bold">Dossiers reçus par jour{days > 14 && <span className="text-[15px] font-normal text-muted"> (14 derniers jours)</span>}</h2><DailyChart days={k.perDay} /></section>
        <section className="card p-5">
          <h2 className="text-xl font-bold">Avec ou sans dossier préparé</h2>
          <table className="num mt-3 w-full text-left text-[15px]">
            <thead className="border-b border-line text-sm text-muted"><tr><th className="py-1.5 font-semibold">Durée moyenne</th><th className="py-1.5 font-semibold">Préparé</th><th className="py-1.5 font-semibold">Sans dossier</th></tr></thead>
            <tbody className="divide-y divide-line">
              <tr><th scope="row" className="py-2 font-normal">Arrivée → traitement</th><td>{duration(row("prepared")?.wait ?? null)}</td><td>{duration(row("walk_in")?.wait ?? null)}</td></tr>
              <tr><th scope="row" className="py-2 font-normal">Traitement</th><td>{duration(row("prepared")?.handling ?? null)}</td><td>{duration(row("walk_in")?.handling ?? null)}</td></tr>
              <tr><th scope="row" className="py-2 font-normal">Visites clôturées</th><td>{row("prepared")?.n ?? 0}</td><td>{row("walk_in")?.n ?? 0}</td></tr>
            </tbody>
          </table>
          <p className="mt-3 text-[15px] text-muted">{fictional ? "Dans le jeu fictif, les deux groupes sont tirés de la même loi : tout écart est dû au hasard. Seul un pilote peut mesurer un effet." : "Un écart n'est concluant qu'avec un volume suffisant et des motifs comparables."}</p>
        </section>
        <section className="card p-5"><h2 className="mb-2 text-xl font-bold">Par catégorie</h2><BarList items={k.byService} caption="Dossiers par catégorie" /></section>
        <section className="card p-5"><h2 className="mb-2 text-xl font-bold">Par point de service</h2><BarList items={k.byPoint} caption="Dossiers par point de service" /></section>
      </div>

      <details className="card mt-6 p-5">
        <summary className="w-fit text-lg font-bold">Définitions</summary>
        <dl className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {([
            ["Arrivée → traitement", "De l'arrivée enregistrée au guichet au début du traitement."],
            ["Traitement", "Du début du traitement à la clôture, attente d'un complément comprise."],
            ["Informations redemandées", "Minutes déclarées par l'agent à la clôture. Champ facultatif."],
            ["Premier message → clôture", "Comprend le délai avant le déplacement du client. Hors clients non venus."],
            ["Dossiers préparés", "Arrivées avec un dossier préparé, parmi toutes les arrivées enregistrées."],
            ["Dossiers retrouvés", "Recherches par référence ou QR code qui aboutissent, parmi toutes les recherches."],
            ["Résolution", "Visites clôturées « résolu », parmi les visites clôturées. Hors clients non venus."],
            ["Premier contact", "Visites résolues sans demande de complément, parmi les visites clôturées."],
            ["Transfert vers un agent", "Conversations ayant donné un dossier, parmi celles dont le besoin a été identifié."],
            ["Satisfaction", "Moyenne des notes de 1 à 5 laissées par les clients après clôture."],
          ] as const).map(([t, x]) => <div key={t}><dt className="font-semibold">{t}</dt><dd className="text-muted">{x}</dd></div>)}
        </dl>
      </details>
      {staff.role === "admin" && <p className="mt-4 text-[15px]"><Link href="/admin" className="underline underline-offset-4">Conservation des données</Link></p>}
    </>
  );
}
