import Link from "next/link";
import { RequestForm } from "@/components/request-form";
import { Mark } from "@/components/ui";
import { PLATFORM, theme } from "@/lib/brand";

export const metadata = { title: "Demander mon chat" };

export default function Page() {
  return (
    <div lang="fr" style={theme(PLATFORM)} className="min-h-dvh bg-surface">
      <header className="mx-auto flex max-w-5xl px-4 py-4 sm:px-6"><Link href="/" className="rounded-ctl"><Mark name="Smart Assist" sub="Pour les entreprises" /></Link></header>
      <main id="contenu" className="mx-auto max-w-md px-4 pb-16 pt-8 sm:px-6">
        <h1 className="text-[32px] font-bold leading-tight">Demander mon chat</h1>
        <p className="mt-1 text-muted">Laissez-nous vos coordonnées. Nous récupérons vos documents et nous installons votre chat, à votre nom.</p>
        <RequestForm />
      </main>
    </div>
  );
}
