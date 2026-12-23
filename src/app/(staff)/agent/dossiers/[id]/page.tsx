import { notFound } from "next/navigation";
import { CaseFile } from "@/components/staff/case-file";
import { requireStaffPage } from "@/server/auth/staff";
import { getCase } from "@/server/cases/staff";
import { AppError } from "@/server/errors";
import { uuid } from "@/server/http";

export const metadata = { title: "Dossier de visite" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await requireStaffPage(["agent", "supervisor", "admin"], `/agent/dossiers/${id}`);
  if (!uuid.safeParse(id).success) notFound();
  const c = await getCase(staff, id).catch((e: unknown) => {
    if (e instanceof AppError) notFound();
    throw e;
  });
  return <CaseFile c={c} me={{ userId: staff.id, role: staff.role }} />;
}
