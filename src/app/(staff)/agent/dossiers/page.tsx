import { Search } from "lucide-react";
import Link from "next/link";
import { CaseTable } from "@/components/staff/case-table";
import { PageHead } from "@/components/staff/page-head";
import { requireStaffPage } from "@/server/auth/staff";
import { listCases } from "@/server/cases/staff";
import { CATALOG } from "@/server/db/seed/data";

export const metadata = { title: "Dossiers de visite" };
const STATUSES = [["open", "Tous les dossiers actifs"], ["submitted", "En attente"], ["accepted", "Pris en charge"], ["in_progress", "En cours"], ["info_requested", "Complément à vérifier"], ["closed", "Terminés"]] as const;
const ORIGINS = [["prepared", "Préparés par le conseiller"], ["walk_in", "Sans dossier préparé"]] as const;
const pick = (v: string | string[] | undefined) => (typeof v === "string" ? v.slice(0, 100) : "");

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const staff = await requireStaffPage(["agent", "supervisor", "admin"], "/agent/dossiers");
  const p = await searchParams;
  const [q, etat, motif, origine] = [pick(p.q), pick(p.etat), pick(p.motif), pick(p.origine)];
  const cases = await listCases(staff, { q, status: etat, service: motif, origin: origine, limit: 200 });
  const filtered = q || etat || motif || origine;
  return (
    <>
      <PageHead title="Dossiers de visite">{staff.role === "admin" ? "Tous les points de service." : `Uniquement les dossiers transmis à ${staff.pointName}.`}</PageHead>
      <form role="search" className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))_auto]">
        <div><label htmlFor="q" className="sr-only">Référence ou mot du résumé</label><input id="q" name="q" type="search" defaultValue={q} placeholder="Référence ou mot du résumé" className="field" /></div>
        <div><label htmlFor="etat" className="sr-only">État</label><select id="etat" name="etat" defaultValue={etat} className="field"><option value="">Tous les états</option>{STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
        <div><label htmlFor="motif" className="sr-only">Motif</label><select id="motif" name="motif" defaultValue={motif} className="field"><option value="">Tous les motifs</option>{CATALOG.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
        <div><label htmlFor="origine" className="sr-only">Origine</label><select id="origine" name="origine" defaultValue={origine} className="field"><option value="">Toutes les origines</option>{ORIGINS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
        <button className="btn btn-soft"><Search aria-hidden className="size-4" />Filtrer</button>
      </form>
      <p className="mb-2 text-[15px] text-muted" role="status">{cases.length} dossier{cases.length > 1 ? "s" : ""}{filtered && <>. <Link href="/agent/dossiers" className="font-semibold text-ink underline underline-offset-4">Effacer les filtres</Link></>}</p>
      <CaseTable cases={cases} now={new Date()} />
    </>
  );
}
