import { PlatformConsole } from "@/components/console/platform-console";
import { PLATFORM_VIEWS, type View } from "@/components/console/platform-views";
import { CONSOLE, theme } from "@/lib/brand";
import { requirePlatformPage } from "@/server/auth/staff";
import { billingOverview, listPlans } from "@/server/billing/service";
import { AIRTEL, listCompanies, listRequests } from "@/server/companies/service";
import { platformJournal } from "@/server/platform/journal";
import { platformHome, withHealth } from "@/server/platform/overview";
import { localDate } from "@/server/time";

export const metadata = { title: "Administration générale" };

export default async function Page({ searchParams }: { searchParams: Promise<{ vue?: string; entreprise?: string }> }) {
  const staff = await requirePlatformPage("/plateforme");
  const today = localDate();
  const { vue, entreprise } = await searchParams;
  const slug = entreprise?.trim() || null;
  const [companies, requests, billing, plans, home, recent, journal] = [await listCompanies(staff), await listRequests(staff), await billingOverview(staff, today), await listPlans(staff),
    await platformHome(staff, today), await platformJournal(staff, { limit: 5 }), await platformJournal(staff, { slug: slug ?? undefined })];
  return (
    <div style={theme(CONSOLE)}>
      <PlatformConsole companies={withHealth(companies, billing.rows, today)} home={home} recent={recent} journal={journal} journalSlug={slug} requests={requests} user={{ name: staff.fullName, email: staff.email }} airtel={staff.companyId === AIRTEL}
        billing={billing} plans={plans} start={PLATFORM_VIEWS.includes(vue as View) ? (vue as View) : "tableau"} />
    </div>
  );
}
