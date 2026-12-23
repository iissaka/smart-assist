import Link from "next/link";
import { Mark } from "@/components/ui";
import { config } from "@/server/config";

export const metadata = { title: "L'idée" };

const COMPARE: [string, string, string][] = [
  ["Avant de partir", "Le client ne sait pas quoi apporter, ni où aller.", "Il décrit son problème en français ou en haoussa. Il apprend quoi apporter et quel point peut l'aider."],
  ["Au guichet", "Il raconte tout depuis le début. L'agent pose les questions de base et explique la démarche.", "L'agent ouvre le dossier et lit un résumé. Le client n'a plus qu'à le confirmer."],
  ["Le traitement", "La vérification commence après toutes ces questions.", "L'agent commence par la vérification, que lui seul peut faire."],
];
const TICKET: [string, string, string][] = [
  ["Déclaré par le client", "SIM achetée à un vendeur ambulant, sans pièce d'identité demandée", ""],
  ["Déjà expliqué", "Pourquoi faire vérifier l'identification de sa SIM", ""],
  ["Reste à vérifier", "L'identité du client et le nom lié à la ligne", "text-wait"],
  ["Réservé à l'agent", "Consulter le titulaire, décider d'une régularisation", "text-brand-dark"],
];
const ROLES: [string, string][] = [
  ["L'IA prépare", "Elle écoute, explique à partir de documents validés et rédige le résumé. Elle n'a accès à aucun compte ni à aucune ligne."],
  ["Le client choisit", "Il choisit son point de service parmi les plus proches. Rien ne part avant ce choix, et il peut annuler."],
  ["L'agent décide", "Il contrôle la pièce d'identité, vérifie et clôture. Aucune décision n'est automatique."],
];
const REPORT = "https://www.airtel.africa/assets/pdf/annual-report/Annual-Report-and-Accounts-2021-22_FULL-REPORT.pdf";
const FACTS: [string, string][] = [
  ["+61 %", "de points de vente exclusifs au Niger"],
  ["+48 %", "de points de vente qui activent des clients"],
  ["+61 %", "d'usage d'internet mobile"],
];
const PROVE: [string, string][] = [
  ["Le client répète-t-il moins ?", "Minutes passées à redemander des informations, avec et sans dossier préparé"],
  ["Vient-il une seule fois ?", "Part des visites résolues au premier contact"],
  ["Le résumé est-il fiable ?", "Part des dossiers confirmés sans correction par l'agent"],
];

export default function Page() {
  return (
    <article lang="fr" className="idee mx-auto max-w-5xl">
      <div className="mb-6 hidden print:block"><Mark /></div>
      <header className="max-w-3xl">
        <h1 className="text-[34px] font-bold leading-[1.1] sm:text-[46px]">Le client explique une seule fois. L&apos;agent commence au bon endroit.</h1>
        <p className="mt-4 text-xl leading-relaxed text-muted">Un conseiller IA prépare la visite en agence avant le déplacement. Son dossier l&apos;attend au guichet.</p>
        <div className="mt-5 flex flex-wrap gap-2 print:hidden">
          <Link href="/c/airtel" className="btn btn-primary">Essayer le conseiller</Link>
          {config.demoMode && <Link href="/demo" className="btn btn-line">Suivre la démonstration</Link>}
        </div>
      </header>

      <section className="mt-12 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div>
          <h2 className="text-2xl font-bold">Un exemple : une SIM achetée dans la rue</h2>
          <p className="mt-1 text-muted">Le client craint qu&apos;elle soit enregistrée au nom du vendeur.</p>
          <table className="mt-4 w-full text-left max-sm:block">
            <thead className="max-sm:sr-only"><tr className="border-b border-line-strong"><th className="w-[22%] py-2" /><th className="w-[36%] py-2 pr-5 font-semibold text-muted">Sans préparation</th><th className="py-2 font-semibold text-brand-dark">Avec le dossier préparé</th></tr></thead>
            <tbody className="divide-y divide-line max-sm:block">
              {COMPARE.map(([when, without, withIt]) => (
                <tr key={when} className="align-top max-sm:block max-sm:py-4">
                  <th scope="row" className="py-4 pr-4 font-bold max-sm:block max-sm:py-0">{when}</th>
                  <td className="py-4 pr-5 text-muted max-sm:block max-sm:py-1 max-sm:pr-0"><b className="font-semibold sm:sr-only">Sans : </b>{without}</td>
                  <td className="py-4 max-sm:block max-sm:py-1"><b className="font-semibold text-brand-dark sm:sr-only">Avec : </b>{withIt}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-[15px] text-muted">La colonne « sans préparation » est une hypothèse de travail, à observer en agence.</p>
        </div>
        <div className="ticket break-inside-avoid pb-5 lg:mt-1">
          <h2 className="px-5 pt-4 text-lg font-bold">Ce que l&apos;agent reçoit</h2>
          <p className="px-5 pb-4 text-[15px] text-muted">Quatre niveaux, jamais mélangés</p>
          <div className="ticket-tear" />
          <dl className="space-y-3.5 px-5 pt-4">{TICKET.map(([k, v, tone]) => <div key={k}><dt className={`text-sm font-semibold ${tone || "text-muted"}`}>{k}</dt><dd>{v}</dd></div>)}</dl>
        </div>
      </section>

      <section className="mt-12 break-inside-avoid">
        <h2 className="text-2xl font-bold">L&apos;IA prépare, l&apos;humain décide</h2>
        <dl className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-3">{ROLES.map(([k, v]) => <div key={k} className="border-t-[3px] border-brand pt-3"><dt className="text-lg font-bold">{k}</dt><dd className="mt-1">{v}</dd></div>)}</dl>
      </section>

      <section className="mt-12 break-inside-avoid">
        <h2 className="text-2xl font-bold">Ce qu&apos;Airtel publie sur le Niger</h2>
        <p className="mt-1 max-w-[65ch] text-muted">En un an, sur l&apos;exercice clos en mars 2022. Plus de points et plus d&apos;usages, c&apos;est aussi plus de clients à accompagner.</p>
        <dl className="mt-4 grid gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-3">
          {FACTS.map(([n, label]) => <div key={label} className="flex flex-col-reverse justify-end bg-surface p-5"><dt className="mt-1">{label}</dt><dd className="text-3xl font-bold">{n}</dd></div>)}
        </dl>
        <p className="mt-3 text-[15px] text-muted">Source : <a href={REPORT} target="_blank" rel="noreferrer" className="underline decoration-line-strong underline-offset-4">Airtel Africa, rapport annuel 2021-22, p. 37 (en anglais)</a></p>
      </section>

      <section className="mt-12 break-inside-avoid">
        <h2 className="text-2xl font-bold">Ce qu&apos;un pilote doit prouver</h2>
        <p className="mt-1 max-w-[65ch] text-muted">Le temps perdu au guichet n&apos;est pas encore mesuré. Aucun gain n&apos;est donc annoncé : l&apos;outil est prêt à le mesurer.</p>
        <dl className="mt-4 divide-y divide-line border-y border-line">{PROVE.map(([q, m]) => <div key={q} className="grid gap-x-6 py-3 sm:grid-cols-[18rem_1fr]"><dt className="font-bold">{q}</dt><dd>{m}</dd></div>)}</dl>
      </section>

      <p className="mt-10 text-[15px] text-muted">Proposition construite à partir des ressources publiques d&apos;Airtel et d&apos;OpenStreetMap. Rapport consulté le 17 décembre 2026.</p>
    </article>
  );
}
