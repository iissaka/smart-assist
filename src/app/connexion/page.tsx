import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/staff/login-form";
import { Mark } from "@/components/ui";
import { PLATFORM, theme } from "@/lib/brand";
import { currentStaff, homeOf } from "@/server/auth/staff";
import { config } from "@/server/config";
import { DEMO_PASSWORD, DEMO_USERS } from "@/server/db/seed/data";

export const metadata = { title: "Connexion" };

/** Seules les adresses internes sont acceptées, pour empêcher une redirection vers un autre site. */
const safePath = (p: string | undefined) => (p && /^\/(agent|admin|indicateurs|q|plateforme)(\/|\?|$)/.test(p) && !p.includes("\\") ? p : null);

export default async function Page({ searchParams }: { searchParams: Promise<{ suite?: string }> }) {
  const next = safePath((await searchParams).suite);
  const staff = await currentStaff();
  if (staff) redirect(next ?? homeOf(staff));
  return (
    <div style={theme(PLATFORM)} className="min-h-dvh bg-surface">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6"><Link href="/" className="rounded-ctl"><Mark name="Smart Assist" sub="Le chat de votre entreprise" /></Link></header>
      <main id="contenu" className={`mx-auto px-4 pb-16 pt-8 sm:px-6 ${config.demoMode ? "max-w-4xl" : "max-w-md"}`}>
        <h1 className="text-[32px] font-bold leading-tight">Se connecter</h1>
        <p className="mt-1 text-muted">Pour l&apos;administration, les agences et l&apos;équipe des entreprises clientes. Pas encore de chat ? <Link href="/demande" className="font-semibold text-ink underline underline-offset-4">Demandez le vôtre</Link>.</p>
        <LoginForm next={next} demo={config.demoMode ? { password: DEMO_PASSWORD, users: DEMO_USERS.map(({ email, name, note }) => ({ email, name, note })) } : null} />
      </main>
    </div>
  );
}
