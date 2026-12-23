import Link from "next/link";
import { Badge, StatusBadge } from "@/components/ui";
import { date, elapsed, time } from "@/lib/format";
import { PRIORITY } from "@/lib/labels";
import type { CaseRow } from "@/server/cases/staff";

const PriorityTag = ({ c }: { c: CaseRow }) => c.priority === "normal"
  ? <span className="text-muted">{PRIORITY.normal}</span>
  : <Badge tone={c.priority === "high" ? "alert" : "wait"}>{PRIORITY[c.priority]}</Badge>;

/** Le motif est déjà affiché au-dessus : on ne garde que ce qui distingue le dossier. */
const shortSummary = (c: CaseRow) => {
  const s = c.summary?.replace(`${c.serviceLabel}. `, "").replace(/^Le client déclare : /, "");
  return s ? s[0]!.toUpperCase() + s.slice(1) : "Contenu effacé";
};

/** Tableau dense sur grand écran, fiches empilées sur mobile. */
export function CaseTable({ cases, now, compact = false, showPoint = false, head }: { cases: CaseRow[]; now: Date; compact?: boolean; showPoint?: boolean; head?: React.ReactNode }) {
  const heads = ["Référence", "Motif et résumé", ...(compact ? [] : ["Priorité"]), "État", ...(compact ? [] : ["Point de service"]), "Reçu", ...(compact ? [] : ["Accord"]), ""];
  return (
    <div className="card overflow-hidden">
      {head}
      <table className="w-full text-[15px] max-lg:block">
        <thead className="border-b border-line bg-canvas text-left text-sm text-muted max-lg:sr-only">
          <tr>{heads.map((h) => <th key={h || "voir"} scope="col" className="px-3 py-2 font-semibold first:pl-4">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line max-lg:block">
          {cases.map((c) => {
            const here = c.arrivedAt && c.status !== "closed";
            return (
              <tr key={c.id} data-testid="case-row" className="relative align-top hover:bg-canvas max-lg:flex max-lg:flex-wrap max-lg:items-center max-lg:gap-x-3 max-lg:gap-y-1.5 max-lg:p-4 lg:[&>td]:px-3 lg:[&>td]:py-3 lg:[&>td:first-child]:pl-4">
                <td className="whitespace-nowrap">
                  <Link href={`/agent/dossiers/${c.id}`} className="num font-bold after:absolute after:inset-0">{c.reference}</Link>
                  {here && <span className="block text-sm font-semibold text-brand-dark max-lg:ml-2 max-lg:inline">Client présent</span>}
                </td>
                <td className="max-lg:order-last max-lg:w-full lg:max-w-[30rem]"><span className="font-semibold">{c.serviceLabel}</span>{showPoint && <span className="block text-sm text-brand-dark">{c.pointName}</span>}<span className="line-clamp-2 text-muted">{shortSummary(c)}</span></td>
                {!compact && <td title={c.priorityReason}><PriorityTag c={c} /></td>}
                <td><StatusBadge status={c.status} />{compact && c.priority !== "normal" && <span title={c.priorityReason} className="mt-1 block text-sm font-semibold text-brand-dark max-lg:ml-2 max-lg:inline">Priorité {PRIORITY[c.priority].toLowerCase()}</span>}{c.assigneeName && <span className="block text-sm text-muted max-lg:hidden">{c.assigneeName.replace(" (fictif)", "")}</span>}</td>
                {!compact && <td className="max-lg:hidden">{c.pointName}</td>}
                <td className="num whitespace-nowrap">{!compact && <span className="max-lg:hidden">{date(c.submittedAt)}, {time(c.submittedAt)}</span>}<span className={compact ? "" : "block text-sm text-muted"}>{c.status === "closed" ? "clôturé" : `il y a ${elapsed(c.submittedAt, now)}`}</span></td>
                {!compact && <td className="max-lg:hidden">{c.origin === "walk_in" ? <span className="text-muted">Sans dossier préparé</span> : c.hasConsent ? (c.transcriptShared ? "Résumé et historique" : "Résumé seul") : "Non"}</td>}
                <td aria-hidden className="max-lg:hidden"><span className="inline-flex min-h-9 items-center rounded-ctl bg-brand px-3.5 text-sm font-semibold text-white">Voir</span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {cases.length === 0 && <p className="px-5 py-10 text-center text-muted">Aucun dossier ne correspond. Les dossiers arrivent ici dès qu&apos;un client donne son accord.</p>}
    </div>
  );
}
