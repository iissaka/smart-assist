import { ScrollText } from "lucide-react";
import { Empty, PageHead } from "@/components/space/shell";
import { dateTime } from "@/lib/format";
import { requireCompanyPage } from "@/server/auth/staff";
import { spaceJournal } from "@/server/space/service";

export const metadata = { title: "Journal" };
const ACTION: Record<string, string> = {
  "auth.login": "Connexion", "space.conversation.read": "Lecture d'une conversation", "space.question.answer": "Réponse à une question", "space.question.dismiss": "Question écartée",
  "lead.done": "Demande de rappel traitée", "lead.reopen": "Demande de rappel rouverte", "user.create": "Compte créé", "user.reset": "Nouveau mot de passe", "user.enable": "Compte réactivé", "user.disable": "Compte désactivé",
};

export default async function Page() {
  const staff = await requireCompanyPage("/espace/journal", ["owner"]);
  const lines = await spaceJournal(staff);
  return (
    <>
      <PageHead title="Journal" lead="Les 100 dernières actions des comptes de votre entreprise." />
      {!lines.length ? <Empty icon={ScrollText} title="Journal vide" text="Les connexions et les actions de votre équipe s'affichent ici." /> : (
        <div className="card"><div className="table-responsive"><table className="table mb-0 align-middle">
          <thead><tr><th scope="col">Date</th><th scope="col">Personne</th><th scope="col">Action</th></tr></thead>
          <tbody>{lines.map((l, i) => (
            <tr key={i} data-testid="journal-line"><td className="text-nowrap">{dateTime(l.at)}</td><td>{l.who}</td><td>{ACTION[l.action] ?? l.action}{!l.success && <span className="badge text-bg-danger ms-2">refusé</span>}</td></tr>
          ))}</tbody>
        </table></div></div>
      )}
    </>
  );
}
