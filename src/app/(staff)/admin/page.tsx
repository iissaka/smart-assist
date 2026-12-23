import { UsersPanel } from "@/components/staff/users-panel";
import { MaintenancePanel } from "@/components/staff/maintenance-panel";
import { PageHead } from "@/components/staff/page-head";
import { listUsers } from "@/server/admin/service";
import { requireStaffPage } from "@/server/auth/staff";
import { config } from "@/server/config";
import { aiStatus } from "@/server/conversation/service";
import { listPoints } from "@/server/locations/service";
import { embeddings } from "@/server/rag/embed";

export const metadata = { title: "Administration" };

export default async function Page() {
  const staff = await requireStaffPage(["admin"], "/admin");
  const users = await listUsers(staff);
  const points = (await listPoints()).filter((p) => p.acceptsCases);
  const settings: [string, string][] = [
    ["Mode", config.demoMode ? "Démonstration, données fictives" : "Exploitation"],
    ["Base de données", config.databaseUrl ? "PostgreSQL distant" : "PostgreSQL embarqué (PGlite)"],
    ["IA du conseiller", "Réseau de neurones du projet, sur ce serveur"],
    ["Rédaction des réponses", aiStatus() === "local" ? "Fiches validées, sans modèle de rédaction" : `Modèle ouvert ${config.modelName}, sur votre serveur`],
    ["Recherche documentaire", `Plein texte et vecteurs (${embeddings().name})`],
    ["Intégrations opérateur", "Aucune. L'agent vérifie dans ses outils habituels"],
  ];
  return (
    <>
      <PageHead title="Paramètres">Configuration, données et utilisateurs de la plateforme.</PageHead>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <section className="card p-5">
          <h2 className="text-xl font-bold">Configuration active</h2>
          <dl className="mt-2 divide-y divide-line">{settings.map(([k, v]) => <div key={k} className="flex flex-wrap justify-between gap-x-6 py-2"><dt className="text-muted">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
        </section>
        <section className="card p-5">
          <h2 className="text-xl font-bold">Données</h2>
          <MaintenancePanel demo={config.demoMode} expiry={config.caseExpiryDays} retention={config.caseRetentionDays} conversations={config.conversationRetentionDays} />
        </section>
        <UsersPanel users={users} points={points.map(({ id, name }) => ({ id, name }))} me={staff.id} />
      </div>
    </>
  );
}
