import { StaffNav } from "@/components/staff/staff-nav";
import { requireStaffPage } from "@/server/auth/staff";
import { config } from "@/server/config";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaffPage();
  return (
    <div lang="fr" className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <StaffNav staff={staff} />
      <div className="min-w-0">
        {config.demoMode && <p className="border-b border-line bg-wait-tint px-4 py-1.5 text-[13px] text-wait sm:px-6">Mode démonstration. Données fictives, aucune connexion aux systèmes d&apos;un opérateur : les vérifications officielles sont simulées.</p>}
        <main id="contenu" className="mx-auto max-w-[84rem] px-4 pb-14 pt-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
