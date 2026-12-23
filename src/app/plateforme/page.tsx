import { PlatformConsole } from "@/components/console/platform-console";
import { PLATFORM, theme } from "@/lib/brand";
import { requirePlatformPage } from "@/server/auth/staff";
import { AIRTEL, listCompanies, listRequests } from "@/server/companies/service";

export const metadata = { title: "Administration générale" };

export default async function Page({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  const staff = await requirePlatformPage("/plateforme");
  const [companies, requests] = [await listCompanies(staff), await listRequests(staff)];
  return (
    <div style={theme(PLATFORM)}>
      <PlatformConsole companies={companies} requests={requests} user={{ name: staff.fullName, email: staff.email }} airtel={staff.companyId === AIRTEL}
        start={(await searchParams).vue === "demandes" ? "demandes" : "entreprises"} />
    </div>
  );
}
