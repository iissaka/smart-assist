import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CompanyFace, titleOf } from "@/components/company-mark";
import { PrintButton } from "@/components/print-button";
import { theme } from "@/lib/brand";
import { periodLabel, reportByToken, REPORT_DAYS } from "@/server/reports/service";

export const metadata: Metadata = { title: "Rapport d'activité", robots: { index: false, follow: false } };

const nf = new Intl.NumberFormat("fr-FR");
function compare(now: number | null, before: number | null, unit = "") {
  if (now === null || before === null) return "Pas de comparaison possible";
  const d = now - before;
  if (d === 0) return "Comme la période d'avant";
  return `${d > 0 ? "+" : "−"}${nf.format(Math.abs(d))}${unit} par rapport à la période d'avant`;
}

/** Rapport d'activité du chat d'une entreprise : lisible sans compte, par son lien privé. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const found = await reportByToken((await params).token);
  if (!found) notFound();
  const { company: c, report: r, data: d } = found;
  const tiles = [
    { label: "Conversations", value: nf.format(d.chats), note: compare(d.chats, d.previous.chats) },
    { label: "Questions posées", value: nf.format(d.questions), note: compare(d.questions, d.previous.questions) },
    { label: "Réponses trouvées", value: d.answered === null ? "—" : `${d.answered} %`, note: compare(d.answered, d.previous.answered, " points") },
    { label: "Questions sans réponse", value: nf.format(d.missed.length), note: d.missed.length ? "Listées plus bas" : "Aucune" },
  ];
  return (
    <div lang="fr" style={theme(c.color)} className="min-h-dvh bg-canvas print:bg-white">
      <main id="contenu" className="mx-auto max-w-3xl space-y-6 px-4 pb-16 pt-8 sm:px-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <span className="flex items-center gap-3 text-lg font-bold">
            <CompanyFace company={{ logo: c.hasLogo ? `/c/${c.slug}/logo?v=${c.revision}` : null }} className="size-11" />{titleOf(c)}
          </span>
          <PrintButton />
        </header>
        <div>
          <h1 className="text-[28px] font-bold leading-tight sm:text-[34px]">Rapport d&apos;activité du chat</h1>
          <p className="mt-1 text-muted">Activité {periodLabel(r)}. Les essais de l&apos;équipe ne sont pas comptés.</p>
        </div>

        <section aria-label="Chiffres clés" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-2xl border border-line bg-white p-5" data-testid="report-tile">
              <p className="text-sm font-semibold text-muted">{t.label}</p>
              <p className="mt-1 text-[34px] font-bold leading-none tabular-nums">{t.value}</p>
              <p className="mt-2 text-sm text-muted">{t.note}</p>
            </div>
          ))}
        </section>

        <section className="rounded-2xl border border-line bg-white p-5">
          <h2 className="text-lg font-bold">Questions les plus posées</h2>
          {d.top.length ? (
            <ol className="mt-3 divide-y divide-line">
              {d.top.map((t) => (
                <li key={t.q} className="flex items-baseline justify-between gap-4 py-2.5">
                  <span>{t.q}</span><span className="shrink-0 text-sm font-semibold tabular-nums text-muted">{t.n} fois</span>
                </li>
              ))}
            </ol>
          ) : <p className="mt-2 text-muted">Aucune question sur cette période.</p>}
        </section>

        <section className="rounded-2xl border border-line bg-white p-5">
          <h2 className="text-lg font-bold">Questions restées sans réponse</h2>
          {d.missed.length ? (
            <>
              <p className="mt-1 text-sm text-muted">Envoyez-nous la réponse : nous l&apos;ajoutons au chat, qui s&apos;en souviendra.</p>
              <ul className="mt-3 list-disc space-y-1.5 pl-5">{d.missed.map((q) => <li key={q}>{q}</li>)}</ul>
            </>
          ) : <p className="mt-2 text-muted">Le chat a trouvé une réponse à toutes les questions.</p>}
        </section>

        <p className="text-sm text-muted">Rapport préparé par Smart Assist. Ce lien est personnel et reste valable {REPORT_DAYS} jours. Les questions sont reprises telles qu&apos;écrites, après masquage des numéros et des codes ; rien n&apos;indique qui les a posées.</p>
      </main>
    </div>
  );
}
