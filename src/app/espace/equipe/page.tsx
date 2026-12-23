import { PageHead } from "@/components/space/shell";
import { TeamView } from "@/components/space/team-view";
import { requireCompanyPage } from "@/server/auth/staff";
import { baseUrl } from "@/server/http";
import { teamOf } from "@/server/space/team";

export const metadata = { title: "Utilisateurs" };

export default async function Page() {
  const staff = await requireCompanyPage("/espace/equipe", ["owner"]);
  return (
    <>
      <PageHead title="Utilisateurs" lead="Les personnes de votre entreprise qui ont accès à cet espace." />
      <TeamView team={await teamOf(staff)} me={staff.id} loginUrl={`${await baseUrl()}/connexion`} />
    </>
  );
}
