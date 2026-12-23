import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHead } from "@/components/staff/page-head";
import { PointForm } from "@/components/staff/point-form";
import { requireStaffPage } from "@/server/auth/staff";
import { uuid } from "@/server/http";
import { getPoint } from "@/server/locations/service";

export const metadata = { title: "Fiche d'un point de service" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await requireStaffPage(["admin"], `/admin/points/${id}`);
  const isNew = id === "nouveau";
  if (!isNew && !uuid.safeParse(id).success) notFound();
  const point = isNew ? null : await getPoint(id, { kind: "staff", userId: staff.id, role: staff.role, pointId: null, companyId: staff.companyId });
  if (!isNew && !point) notFound();
  return (
    <>
      <Link href="/admin/points" className="inline-flex min-h-9 items-center gap-1.5 text-[15px] font-semibold text-muted hover:text-ink"><ArrowLeft aria-hidden className="size-4" />Points de service</Link>
      <PageHead title={point?.name ?? "Nouveau point de service"} />
      <PointForm point={point} />
    </>
  );
}
