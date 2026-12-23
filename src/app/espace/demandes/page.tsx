import { LeadsView } from "@/components/space/leads-view";
import { PageHead } from "@/components/space/shell";
import { requireCompanyPage } from "@/server/auth/staff";
import { spaceLeads } from "@/server/space/leads";

export const metadata = { title: "Demandes de rappel" };

export default async function Page() {
  const staff = await requireCompanyPage("/espace/demandes");
  return (
    <>
      <PageHead title="Demandes de rappel" lead="Les clients qui ont laissé leur numéro depuis le chat, avec leur accord. Rappelez-les, puis marquez la demande traitée." />
      <LeadsView leads={await spaceLeads(staff)} />
    </>
  );
}
