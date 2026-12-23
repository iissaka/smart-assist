import type { UiKey } from "@/i18n/ui";
import type { CaseDetails } from "@/server/cases/content";

/** Présentation commune : déclaré, expliqué, à vérifier et réservé à l'agent restent toujours séparés. */
export function CaseDetailsView({ details, t }: { details: CaseDetails; t: (k: UiKey) => string }) {
  const blocks: [UiKey, string[]][] = [
    ["review_said", details.declared],
    ["review_words", details.clientWords.map((w) => `« ${w} »`)],
    ["review_steps", details.stepsDone.filter((s) => s.result !== "skipped").map((s) => s.label)],
    ["review_explained", details.explained],
    ["review_check", details.toVerify],
    ["review_agent", details.agentOnly],
  ];
  return (
    <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
      {blocks.filter(([k, v]) => v.length || k === "review_said").map(([k, v]) => (
        <div key={k}>
          <dt className="font-bold">{t(k)}</dt>
          <dd>{v.length ? <ul className="mt-1 space-y-1">{v.map((x) => <li key={x} className="border-l-[3px] border-brand/25 pl-3">{x}</li>)}</ul> : <span className="text-muted">{t("review_nothing")}</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
