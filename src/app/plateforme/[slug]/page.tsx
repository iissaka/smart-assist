import type { Metadata } from "next";
import QRCode from "qrcode";
import { CompanyConsole } from "@/components/console/company-console";
import { VIEWS, type View } from "@/components/console/views";
import { theme } from "@/lib/brand";
import { requirePlatformPage } from "@/server/auth/staff";
import { companyBilling, listPlans } from "@/server/billing/service";
import { listChannels } from "@/server/channels/service";
import { companyBySlug, dashboard, managerFor } from "@/server/companies/service";
import { listReports, periodLabel } from "@/server/reports/service";
import { teamOf } from "@/server/space/team";
import { localDate } from "@/server/time";
import { notFound } from "next/navigation";
import { baseUrl } from "@/server/http";
import { QR_LIEN } from "@/lib/features";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ vue?: string; installer?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Réglage : ${(await companyBySlug((await params).slug))?.name ?? "entreprise"}` };
}

/** Réglage du chat d'une entreprise, par l'administration générale. */
export default async function Page({ params, searchParams }: Props) {
  const { slug } = await params;
  const staff = await requirePlatformPage(`/plateforme/${slug}`);
  const data = await dashboard(await managerFor(staff, slug).catch(() => notFound()));
  const base = await baseUrl();
  const link = `${base}/c/${data.company.slug}`;
  const [billing, plans, channels, reports] = [await companyBilling(staff, slug), await listPlans(staff), await listChannels(staff, slug, base), await listReports(staff, slug, base)];
  const team = data.company.engine === "standard" ? await teamOf(await managerFor(staff, slug)) : [];
  const business = { base, today: localDate(), billing, plans, channels, team, reports: { ...reports, reports: reports.reports.map((r) => ({ ...r, period: periodLabel(r) })) } };
  const { vue, installer } = await searchParams;
  const asked = vue as View | undefined;
  return (
    <div style={theme(data.company.color)}>
      <CompanyConsole data={data} link={link} qr={QR_LIEN ? await QRCode.toDataURL(link, { width: 640, margin: 2 }) : ""} user={{ name: staff.fullName, email: staff.email }} start={asked && VIEWS.includes(asked) ? asked : "accueil"} business={business}
        install={installer === "1" && data.company.engine === "standard"} />
    </div>
  );
}
