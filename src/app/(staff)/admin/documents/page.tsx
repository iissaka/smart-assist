import { DocumentManager } from "@/components/staff/document-manager";
import { PageHead } from "@/components/staff/page-head";
import { adminDocuments } from "@/server/admin/service";
import { requireStaffPage } from "@/server/auth/staff";

export const metadata = { title: "Gestion documentaire" };

export default async function Page() {
  const staff = await requireStaffPage(["admin"], "/admin/documents");
  return (
    <>
      <PageHead title="Gestion documentaire">Le conseiller ne répond qu&apos;à partir des documents validés ici. Toute modification repasse en brouillon.</PageHead>
      <DocumentManager docs={await adminDocuments(staff)} />
    </>
  );
}
