import { ExternalLink, FileBarChart } from "lucide-react";
import { Empty, PageHead } from "@/components/space/shell";
import { date } from "@/lib/format";
import { requireCompanyPage } from "@/server/auth/staff";
import { baseUrl } from "@/server/http";
import { periodLabel } from "@/server/reports/service";
import { spaceReports } from "@/server/space/service";

export const metadata = { title: "Rapports" };
const KIND = { daily: "Rapport du jour", weekly: "Rapport de la semaine", manual: "Rapport" } as const;

export default async function Page() {
  const staff = await requireCompanyPage("/espace/rapports");
  const reports = await spaceReports(staff, await baseUrl());
  return (
    <>
      <PageHead title="Rapports" lead="Les rapports d'activité préparés pour votre entreprise. Chaque lien reste valable 90 jours." />
      {!reports.length ? <Empty icon={FileBarChart} title="Pas encore de rapport" text="Smart Assist vous envoie un rapport chaque jour ou chaque semaine. Ils s'affichent aussi ici." /> : (
        <div className="card"><ul className="list-group list-group-flush">
          {reports.map((r) => (
            <li key={r.id} data-testid="report" className="list-group-item d-flex flex-wrap align-items-center gap-3 py-3">
              <span aria-hidden className="icon-tile is-sm"><FileBarChart size={17} /></span>
              <div className="min-w-0 me-auto"><div className="fw-semibold">{KIND[r.kind]}, {periodLabel(r)}</div><div className="small text-body-secondary">Préparé le {date(r.createdAt)}</div></div>
              <a href={r.link} target="_blank" rel="noreferrer" className="btn btn-white btn-sm"><ExternalLink aria-hidden size={15} />Ouvrir</a>
            </li>
          ))}
        </ul></div>
      )}
    </>
  );
}
