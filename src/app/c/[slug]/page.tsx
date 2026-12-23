import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Chat } from "@/components/chat";
import { titleOf } from "@/components/company-mark";
import { LocaleProvider } from "@/i18n/provider";
import { currentLocale } from "@/i18n/server";
import { theme } from "@/lib/brand";
import { companyBySlug } from "@/server/companies/service";
import { config } from "@/server/config";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ apercu?: string; integre?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await companyBySlug((await params).slug);
  return { title: { absolute: c ? titleOf(c) : "Smart Assist" } };
}

/** Le chat d'une entreprise, à son nom et à sa couleur. */
export default async function Page({ params, searchParams }: Props) {
  const c = await companyBySlug((await params).slug);
  if (!c) notFound();
  const visits = c.engine === "visits";
  const q = await searchParams;
  const chat = <Chat company={{ slug: c.slug, name: c.name, engine: c.engine, logo: c.hasLogo ? `/c/${c.slug}/logo?v=${c.revision}` : null }} demo={visits && config.demoMode} preview={q.apercu === "1"} embedded={q.integre === "1"} />;
  return (
    // Le chat d'une entreprise parle la langue de ses fichiers ; seul le module visites a une version haoussa.
    <div style={theme(c.color)} lang={visits ? await currentLocale() : "fr"}>{visits ? chat : <LocaleProvider locale="fr">{chat}</LocaleProvider>}</div>
  );
}
