import { QuestionsView } from "@/components/space/questions-view";
import { PageHead } from "@/components/space/shell";
import { requireCompanyPage } from "@/server/auth/staff";
import { spaceQuestions } from "@/server/space/service";

export const metadata = { title: "Questions à traiter" };

export default async function Page() {
  const staff = await requireCompanyPage("/espace/questions");
  return (
    <>
      <PageHead title="Questions à traiter" lead="Les questions des clients restées sans réponse. Répondez une fois : le chat donnera votre réponse aux suivants." />
      <QuestionsView questions={await spaceQuestions(staff)} />
    </>
  );
}
