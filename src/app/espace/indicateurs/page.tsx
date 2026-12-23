import { ColumnChart } from "@/components/space/column-chart";
import { PageHead } from "@/components/space/shell";
import { requireCompanyPage } from "@/server/auth/staff";
import { spaceTrend } from "@/server/space/service";
import { addDays } from "@/server/time";

export const metadata = { title: "Indicateurs" };
const d = (day: string, o: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00Z`).toLocaleDateString("fr-FR", { ...o, timeZone: "UTC" });

export default async function Page() {
  const staff = await requireCompanyPage("/espace/indicateurs");
  const weeks = await spaceTrend(staff);
  const label = (w: string) => `Semaine du ${d(w, { day: "numeric", month: "long" })} au ${d(addDays(w, 6), { day: "numeric", month: "long" })}`;
  const total = weeks.reduce((s, w) => ({ chats: s.chats + w.chats, questions: s.questions + w.questions }), { chats: 0, questions: 0 });
  return (
    <>
      <PageHead title="Indicateurs" lead={`Les 12 dernières semaines : ${total.chats.toLocaleString("fr-FR")} conversations, ${total.questions.toLocaleString("fr-FR")} questions.`} />
      <div className="card mb-4">
        <div className="card-header"><h2 className="h6 mb-0">Conversations par semaine</h2></div>
        <div className="card-body">
          <ColumnChart label="Nombre de conversations par semaine sur 12 semaines" unit={["conversation", "conversations"]} every={2}
            items={weeks.map((w) => ({ key: w.week, label: label(w.week), short: d(w.week, { day: "numeric", month: "short" }), value: w.chats, detail: w.answered === null ? undefined : `${w.answered} % de réponses trouvées` }))} />
        </div>
      </div>
      <div className="card">
        <div className="card-header"><h2 className="h6 mb-0">Détail par semaine</h2></div>
        <div className="table-responsive"><table className="table mb-0 align-middle">
          <thead><tr><th scope="col">Semaine</th><th scope="col" className="text-end">Conversations</th><th scope="col" className="text-end">Questions</th><th scope="col" className="text-end">Réponses trouvées</th></tr></thead>
          <tbody>{[...weeks].reverse().map((w) => (
            <tr key={w.week}><th scope="row" className="fw-normal">{label(w.week)}</th><td className="text-end">{w.chats}</td><td className="text-end">{w.questions}</td><td className="text-end">{w.answered === null ? "—" : `${w.answered} %`}</td></tr>
          ))}</tbody>
        </table></div>
      </div>
    </>
  );
}
