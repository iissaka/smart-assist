import { Plus } from "lucide-react";
import Link from "next/link";
import { HoursLine } from "@/components/hours";
import { PageHead } from "@/components/staff/page-head";
import { Badge } from "@/components/ui";
import { KIND } from "@/lib/labels";
import { requireStaffPage } from "@/server/auth/staff";
import { listPoints } from "@/server/locations/service";

export const metadata = { title: "Gestion des points de service" };

export default async function Page() {
  const staff = await requireStaffPage(["admin"], "/admin/points");
  const points = await listPoints({ kind: "staff", userId: staff.id, role: staff.role, pointId: null, companyId: staff.companyId });
  return (
    <>
      <PageHead title="Points de service" aside={<Link href="/admin/points/nouveau" className="btn btn-primary"><Plus aria-hidden className="size-4" />Ajouter un point</Link>}>Le client voit toujours la fiabilité des horaires. Au-delà de 90 jours, une vérification est signalée comme ancienne.</PageHead>
      <ul className="card divide-y divide-line">
        {points.map((p) => (
          <li key={p.id} className="relative grid gap-x-6 gap-y-2 p-4 hover:bg-canvas md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] md:items-center">
            <div>
              <Link href={`/admin/points/${p.id}`} className="text-lg font-bold after:absolute after:inset-0">{p.name}</Link>
              <p className="text-[15px] text-muted">{p.code}. {KIND[p.kind].fr}. {p.district}, {p.city}</p>
            </div>
            <HoursLine hours={p.hours} locale="fr" />
            <div className="flex flex-wrap gap-1.5">
              {!p.isActive && <Badge tone="off">Masqué</Badge>}
              {p.acceptsCases ? <Badge tone="done">Reçoit les dossiers</Badge> : <Badge tone="off">Sans dossier</Badge>}
              <Badge tone={p.isFictional ? "off" : "done"}>{p.isFictional ? "Fictif" : "Source publique"}</Badge>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
