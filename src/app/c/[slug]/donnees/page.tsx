import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CompanyFace, titleOf } from "@/components/company-mark";
import { theme } from "@/lib/brand";
import { companyBySlug } from "@/server/companies/service";
import { config } from "@/server/config";

export const metadata = { title: "Vos données" };

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const c = await companyBySlug((await params).slug);
  if (!c) notFound();
  if (c.engine === "visits") redirect("/confidentialite");
  return (
    <div lang="fr" style={theme(c.color)} className="min-h-dvh bg-surface">
      <main id="contenu" className="mx-auto max-w-[68ch] space-y-5 px-4 pb-16 pt-6 sm:px-6">
        <Link href={`/c/${c.slug}`} className="flex w-fit items-center gap-2.5 font-bold"><CompanyFace company={{ logo: c.hasLogo ? `/c/${c.slug}/logo?v=${c.revision}` : null }} />{titleOf(c)}</Link>
        <h1 className="pt-4 text-[28px] font-bold leading-tight sm:text-[34px]">Vos données</h1>
        <p>N&apos;écrivez jamais un code secret ou un mot de passe dans le chat. Vous n&apos;avez pas besoin de donner votre nom.</p>
        <h2 className="text-xl font-bold">Ce qui est enregistré</h2>
        <p>Vos messages et les réponses du chat. Les numéros de téléphone, codes et identifiants repérés sont masqués avant l&apos;enregistrement. Un cookie sans nom relie vos conversations à ce navigateur.</p>
        <h2 className="text-xl font-bold">Ce que voit l&apos;équipe de {c.name}</h2>
        <p>Les conversations, telles qu&apos;enregistrées (numéros et codes masqués), pour répondre mieux et compléter le chat. Rien n&apos;indique qui les a écrites : ni nom, ni numéro, ni adresse.</p>
        <h2 className="text-xl font-bold">Si vous demandez à être rappelé</h2>
        <p>Quand le chat n&apos;a pas la réponse, vous pouvez laisser votre nom et votre numéro, en cochant la case d&apos;accord. Seule l&apos;équipe de {c.name} les voit, pour vous rappeler. Ils sont effacés 30 jours après votre demande.</p>
        <h2 className="text-xl font-bold">Vos conversations</h2>
        <p>Elles restent dans l&apos;historique de ce navigateur et sont effacées après {config.conversationRetentionDays} jours sans activité. Pour en supprimer une tout de suite, ouvrez le menu et touchez la corbeille.</p>
      </main>
    </div>
  );
}
