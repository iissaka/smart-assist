"use client";
import { ScrollText } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { JournalLine } from "@/server/platform/journal";
import { when } from "./platform-home";

/** Journal de l'administration générale, filtrable par entreprise (rechargé par le serveur). */
export function PlatformJournal({ lines, companies, slug }: { lines: JournalLine[]; companies: { slug: string; name: string }[]; slug: string | null }) {
  const router = useRouter();
  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-center gap-2">
        <label htmlFor="journal-entreprise" className="small text-body-secondary">Entreprise</label>
        <select id="journal-entreprise" className="form-select form-select-sm w-auto" value={slug ?? ""}
          onChange={(e) => router.push(e.target.value ? `/plateforme?vue=journal&entreprise=${encodeURIComponent(e.target.value)}` : "/plateforme?vue=journal")}>
          <option value="">Toutes</option>
          {companies.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>
        <span className="small text-body-secondary ms-auto">{lines.length >= 200 ? "Les 200 dernières actions" : `${lines.length} action${lines.length > 1 ? "s" : ""}`}</span>
      </div>
      {lines.length ? (
        <div className="card overflow-hidden"><div className="table-responsive">
          <table className="table align-middle mb-0">
            <thead className="table-light"><tr>
              <th scope="col" className="ps-3 ps-sm-4">Date</th><th scope="col">Action</th><th scope="col" className="d-none d-md-table-cell">Qui</th><th scope="col">Entreprise</th>
            </tr></thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id} data-testid="journal-line">
                  <td className="ps-3 ps-sm-4 text-nowrap text-body-secondary small">{when(l.at)}</td>
                  <td><div className="fw-semibold">{l.label}</div>{l.detail && <div className="small text-body-secondary text-break">{l.detail}</div>}<div className="small text-body-secondary d-md-none">{l.who}</div></td>
                  <td className="d-none d-md-table-cell">{l.who}</td>
                  <td>{l.company ? <Link href={`/plateforme/${l.company.slug}`} className="text-body">{l.company.name}</Link> : <span className="text-body-secondary">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div></div>
      ) : (
        <div className="card"><div className="card-body text-center py-5">
          <span aria-hidden className="icon-tile mx-auto mb-3" style={{ width: "3.5rem", height: "3.5rem", borderRadius: "1rem" }}><ScrollText size={26} /></span>
          <h2 className="h5">Aucune action pour l&apos;instant</h2>
          <p className="text-body-secondary mb-0">Les réglages de l&apos;administration générale s&apos;inscrivent ici.</p>
        </div></div>
      )}
    </div>
  );
}
