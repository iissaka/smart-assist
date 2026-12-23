import type { Metadata } from "next";
import { SpaceShell } from "@/components/space/shell";
import { theme } from "@/lib/brand";
import { requireCompanyPage } from "@/server/auth/staff";
import { companyById } from "@/server/companies/service";
import { asSystem } from "@/server/db";
import { spaceQuestions } from "@/server/space/service";

export const metadata: Metadata = { title: { template: "%s · Espace", default: "Espace" }, robots: { index: false } };

/** Coquille de l'espace : menu, compte, compteurs. Chaque page vérifie aussi la session elle-même. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  const staff = await requireCompanyPage("/espace");
  const company = await companyById(staff.companyId);
  const [questions, [leads]] = await Promise.all([
    spaceQuestions(staff),
    asSystem((tx) => tx.query<{ n: number }>("select count(*)::int as n from company_leads where company_id=$1 and status='new'", [staff.companyId])),
  ]);
  return (
    <div style={theme(company.color)}>
      <SpaceShell company={{ name: company.name, slug: company.slug, logo: company.hasLogo ? `/c/${company.slug}/logo?v=${company.revision}` : null }}
        user={{ name: staff.fullName, email: staff.email, role: staff.role as "owner" | "member" }} counts={{ questions: questions.length, leads: leads!.n }}>
        {children}
      </SpaceShell>
    </div>
  );
}
