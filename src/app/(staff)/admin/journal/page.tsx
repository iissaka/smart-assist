import { PageHead } from "@/components/staff/page-head";
import { Badge } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { listAudit } from "@/server/admin/service";
import { requireStaffPage } from "@/server/auth/staff";

export const metadata = { title: "Journal d'audit" };
const ACTION: Record<string, string> = {
  "auth.login": "Connexion", "access.denied": "Accès refusé", "case.create": "Dossier transmis", "case.view": "Consultation d'un dossier", "case.lookup": "Recherche d'un dossier",
  "case.unlock": "Ouverture par référence et code", "case.walk_in": "Visite sans dossier", "case.arrive": "Arrivée du client", "case.accept": "Prise en charge", "case.start": "Début du traitement",
  "case.request_info": "Complément demandé", "case.resume": "Reprise", "case.close": "Clôture", "consent.revoke": "Accord retiré", "client.erase": "Données supprimées par le client",
  "retention.run": "Purge", "ai.train": "Entraînement de l'IA", "user.create": "Compte créé", "user.reset": "Mot de passe renouvelé", "user.disable": "Compte désactivé", "user.enable": "Compte réactivé", "point.create": "Point de service créé", "point.update": "Point de service modifié", "document.create": "Document créé", "document.update": "Document modifié",
  "document.validated": "Document validé", "document.draft": "Document repassé en brouillon", "document.archived": "Document archivé",
};
const ACTOR: Record<string, string> = { client: "Client", system: "Système", anonymous: "Non authentifié", staff: "Personnel" };

export default async function Page() {
  const staff = await requireStaffPage(["admin", "supervisor"], "/admin/journal");
  const rows = await listAudit(staff);
  return (
    <>
      <PageHead title="Journal d'audit">{staff.role === "admin" ? "150 derniers événements. Aucune donnée personnelle de client n'y figure." : `150 derniers événements de ${staff.pointName}.`}</PageHead>
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-[15px]">
          <thead className="border-b border-line bg-canvas text-sm text-muted"><tr>{["Date", "Événement", "Auteur", "Point de service", "Résultat"].map((h) => <th key={h} className="px-4 py-2 font-semibold">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="num whitespace-nowrap px-4 py-2">{dateTime(r.at)}</td>
                <td className="px-4 py-2 font-semibold">{ACTION[r.action] ?? r.action}{r.metadata.existsOutOfScope === true && <span className="block text-sm font-normal text-brand-dark">Dossier d&apos;un autre point de service</span>}</td>
                <td className="px-4 py-2">{r.actorName?.replace(" (fictif)", "") ?? ACTOR[r.actorType]}</td>
                <td className="px-4 py-2">{r.pointName ?? "—"}</td>
                <td className="px-4 py-2">{r.success ? "Réussi" : <Badge tone="alert">Refusé</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="px-5 py-10 text-center text-muted">Aucun événement pour le moment.</p>}
      </div>
    </>
  );
}
