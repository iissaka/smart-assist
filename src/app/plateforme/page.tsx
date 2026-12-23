import { PlatformConsole } from "@/components/console/platform-console";
import { CONSOLE, theme } from "@/lib/brand";
import { requirePlatformPage } from "@/server/auth/staff";
import { billingOverview, listPlans } from "@/server/billing/service";
import { AIRTEL, listCompanies, listRequests } from "@/server/companies/service";

export const metadata = { title: "Administration générale" };

export default async function Page({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  const staff = await requirePlatformPage("/plateforme");
  const [companies, requests, billing, plans] = [await listCompanies(staff), await listRequests(staff), await billingOverview(staff), await listPlans(staff)];
  const vue = (await searchParams).vue;
  return (
    <div style={theme(CONSOLE)}>
      <PlatformConsole companies={companies} requests={requests} user={{ name: staff.fullName, email: staff.email }} airtel={staff.companyId === AIRTEL}
        billing={billing} plans={plans} start={vue === "demandes" || vue === "abonnements" ? vue : "entreprises"} />
    </div>
  );
}
