import type { Metadata } from "next";
import QRCode from "qrcode";
import { CompanyConsole } from "@/components/console/company-console";
import { VIEWS, type View } from "@/components/console/views";
import { theme } from "@/lib/brand";
import { requirePlatformPage } from "@/server/auth/staff";
import { companyBySlug, dashboard, managerFor } from "@/server/companies/service";
import { notFound } from "next/navigation";
import { baseUrl } from "@/server/http";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ vue?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Réglage : ${(await companyBySlug((await params).slug))?.name ?? "entreprise"}` };
}

/** Réglage du chat d'une entreprise, par l'administration générale. */
export default async function Page({ params, searchParams }: Props) {
  const { slug } = await params;
  const staff = await requirePlatformPage(`/plateforme/${slug}`);
  const data = await dashboard(await managerFor(staff, slug).catch(() => notFound()));
  const link = `${await baseUrl()}/c/${data.company.slug}`;
  const asked = (await searchParams).vue as View | undefined;
  return (
    <div style={theme(data.company.color)}>
      <CompanyConsole data={data} link={link} qr={await QRCode.toDataURL(link, { width: 640, margin: 2 })} user={{ name: staff.fullName, email: staff.email }} start={asked && VIEWS.includes(asked) ? asked : "accueil"} />
    </div>
  );
}
