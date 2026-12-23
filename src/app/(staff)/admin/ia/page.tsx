import { BrainPanel } from "@/components/staff/brain-panel";
import { PageHead } from "@/components/staff/page-head";
import { dateTime } from "@/lib/format";
import { learningState } from "@/server/ai/learning";
import { requireStaffPage } from "@/server/auth/staff";

export const metadata = { title: "IA et apprentissage" };

export default async function Page() {
  const staff = await requireStaffPage(["admin"], "/admin/ia");
  const { info, controlSize, doubts, lessons } = await learningState(staff);
  const facts: [string, string][] = [
    ["Phrases de contrôle comprises", `${Math.round(info.control * 100)} %`], ["Dernier entraînement", dateTime(info.trainedAt)], ["Phrases de l'agence apprises", String(info.learned)],
  ];
  return (
    <>
      <PageHead title="IA et apprentissage">Le réseau de neurones du projet tourne sur ce serveur, sans fournisseur extérieur. Corrigez-le, puis entraînez-le.</PageHead>
      <dl className="mb-2 grid gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-3">{facts.map(([k, v]) => <div key={k} className="flex flex-col-reverse justify-end bg-surface p-5"><dt className="mt-1 text-muted">{k}</dt><dd className="text-2xl font-bold">{v}</dd></div>)}</dl>
      <p className="mb-6 text-[15px] text-muted">Note mesurée sur {controlSize} phrases écrites pour le projet et jamais montrées à l&apos;IA. La vraie mesure viendra des clients.</p>
      <BrainPanel doubts={doubts} lessons={lessons} pending={Math.max(0, lessons.length - info.learned)} />
    </>
  );
}
