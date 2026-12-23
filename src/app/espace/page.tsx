import { HomeView } from "@/components/space/home-view";
import { PageHead } from "@/components/space/shell";
import { requireCompanyPage } from "@/server/auth/staff";
import { spaceHome } from "@/server/space/service";

export const metadata = { title: "Tableau de bord" };

export default async function Page() {
  const staff = await requireCompanyPage("/espace");
  const { company, ...home } = await spaceHome(staff);
  return (
    <>
      <PageHead title={`Bonjour ${staff.fullName.split(" ")[0]}`} lead={`L'activité du chat de ${company.name}, mise à jour à chaque ouverture.`} />
      <HomeView home={home} />
    </>
  );
}
