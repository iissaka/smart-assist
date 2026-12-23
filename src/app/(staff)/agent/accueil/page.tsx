import { LookupBox } from "@/components/staff/lookup-box";
import { PageHead } from "@/components/staff/page-head";
import { WalkInForm } from "@/components/staff/walk-in-form";
import { requireStaffPage } from "@/server/auth/staff";

export const metadata = { title: "Accueil client" };

export default async function Page({ searchParams }: { searchParams: Promise<{ introuvable?: string }> }) {
  await requireStaffPage(["agent", "supervisor"], "/agent/accueil");
  const { introuvable } = await searchParams;
  return (
    <>
      <PageHead title="Accueil client">Retrouvez le dossier préparé, ou enregistrez une visite sans dossier.</PageHead>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="card p-5"><h2 className="text-xl font-bold">Le client a une référence</h2><LookupBox missing={!!introuvable} /></section>
        <section className="card p-5">
          <h2 className="text-xl font-bold">Le client vient sans dossier</h2>
          <p className="mt-1 text-muted">Ces visites servent de point de comparaison pour mesurer l&apos;effet de la préparation.</p>
          <WalkInForm />
        </section>
      </div>
    </>
  );
}
