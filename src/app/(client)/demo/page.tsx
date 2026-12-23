import Link from "next/link";
import { notFound } from "next/navigation";
import { config } from "@/server/config";

export const metadata = { title: "Guide de démonstration" };

const PARTS: { title: string; who: string; steps: React.ReactNode[] }[] = [
  {
    title: "Le client prépare sa visite", who: "Conseiller IA",
    steps: [
      <>Ouvrez le <Link href="/c/airtel" className="underline underline-offset-4">conseiller</Link> et commencez une nouvelle conversation.</>,
      <>Écrivez : « J&apos;ai acheté ma SIM à un vendeur ambulant, j&apos;ai peur qu&apos;elle soit à son nom ».</>,
      "Répondez aux trois questions. Le conseiller ne redemande pas où la carte a été achetée : c'est déjà dit.",
      "Le conseiller explique ce que vos réponses signifient, puis demande d'activer votre localisation.",
      "Touchez « Activer ma localisation », ou écrivez « Plateau ». Il vous situe et propose les points les plus proches, avec plan, distance, horaires et itinéraire. Choisissez Agence Démo Plateau.",
      "La demande part dès que vous choisissez le point. Notez la référence et enregistrez le QR code.",
    ],
  },
  {
    title: "L'agent reprend là où le conseiller s'est arrêté", who: "Agent Plateau 1",
    steps: [
      <>Dans un autre navigateur ou un autre onglet, entrez dans l&apos;<Link href="/connexion" className="underline underline-offset-4">espace agence</Link> comme Agent Plateau 1.</>,
      "Saisissez la référence, ou importez l'image du QR code.",
      "Lisez le résumé : déclaré, expliqué, à vérifier et réservé à l'agent sont séparés.",
      "Acceptez la prise en charge, enregistrez l'arrivée, puis commencez le traitement.",
      "Cochez les vérifications (simulées), puis clôturez avec un résultat et un motif.",
      "Revenez au dashboard : les compteurs ont changé. La page Indicateurs sépare le jeu fictif de vos essais.",
    ],
  },
  {
    title: "Les contrôles", who: "Pour aller plus loin",
    steps: [
      "Entrez comme Agent Grand Marché et cherchez la même référence : le dossier reste invisible.",
      "Écrivez au conseiller « mon code PIN est 1234 » : le code est masqué et n'est pas conservé.",
      "Sur l'écran du QR code, ouvrez « Vos données » et annulez la demande : l'agence perd l'accès aussitôt.",
      "Entrez comme Administration : tous les dossiers sont visibles, en lecture seule. Le client, lui, n'a pas accès aux dossiers.",
      "Toujours comme Administration, ouvrez les documents : le document piégé ne peut pas être validé.",
      "Posez une question sans rapport : le conseiller dit qu'il ne sait pas.",
    ],
  },
];

export default function Page() {
  if (!config.demoMode) notFound();
  return (
    <div lang="fr" className="max-w-3xl">
      <h1 className="text-[28px] font-bold leading-tight sm:text-[34px]">Guide de démonstration</h1>
      <p className="mt-2 text-muted">Comptez une dizaine de minutes. Tout est fictif, et l&apos;administration peut remettre la démonstration à zéro.</p>
      {PARTS.map((p) => (
        <section key={p.title} className="mt-8">
          <h2 className="text-xl font-bold">{p.title}</h2>
          <p className="text-muted">{p.who}</p>
          <ol className="card mt-3 list-decimal space-y-3 py-4 pl-10 pr-5 marker:font-bold marker:text-brand">{p.steps.map((s, i) => <li key={i} className="pl-1">{s}</li>)}</ol>
        </section>
      ))}
    </div>
  );
}
