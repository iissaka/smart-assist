import { ArrowUp, FileSpreadsheet, FileText, FileType2 } from "lucide-react";
import Link from "next/link";
import { Mark } from "@/components/ui";
import { PLATFORM, theme } from "@/lib/brand";
import { QR_LIEN } from "@/lib/features";

const STEPS = [
  ["Envoyez-nous vos documents", "Le catalogue, les tarifs ou les questions fréquentes que vous avez déjà, en PDF, Word, Excel ou texte."],
  ["Nous installons votre chat", "À votre nom, avec votre logo et votre couleur. Nous le tenons à jour."],
  ["Vous partagez le lien", QR_LIEN ? "Sur WhatsApp, sur Facebook ou en QR code au comptoir. Rien à installer pour vos clients." : "Sur WhatsApp, sur Facebook ou sur votre site. Rien à installer pour vos clients."],
];
const FILES = [[FileText, "horaires.pdf"], [FileSpreadsheet, "tarifs.xlsx"], [FileType2, "livraison.docx"]] as const;

/** Page d'accueil de la plateforme : l'idée se comprend en regardant le fichier devenir une réponse. */
export default function Page() {
  return (
    <div lang="fr" style={theme(PLATFORM)} className="min-h-dvh bg-surface">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <Mark name="Smart Assist" sub="Pour les entreprises" />
        <Link href="/connexion" className="btn btn-line shrink-0 whitespace-nowrap rounded-full">Se connecter</Link>
      </header>
      <main id="contenu">
        <section className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-x-14 gap-y-10 px-4 pb-16 pt-8 sm:px-6 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:pt-16">
          <div>
            <h1 className="text-[40px] font-bold leading-[1.05] tracking-tight sm:text-[60px]">Votre entreprise a son chat. Il répond à vos clients.</h1>
            <p className="mt-5 max-w-[46ch] text-lg text-muted">Smart Assist répond en votre nom, jour et nuit, avec vos propres documents. S&apos;il ne sait pas, il le dit et donne votre contact. Vous n&apos;avez rien à régler : nous nous en occupons.</p>
            <Link href="/demande" className="btn btn-primary mt-7 min-h-13 rounded-full px-8 text-lg">Demander mon chat</Link>
          </div>
          <figure style={theme("#b45309")} className="mx-auto w-full max-w-md">
            <div className="flex justify-center">
              {FILES.map(([Icon, name], i) => <span key={name} className={`flex items-center gap-1.5 rounded-xl border border-line bg-surface px-2.5 py-2 text-[13px] font-semibold shadow-card sm:px-3 sm:text-sm ${["-rotate-6 translate-x-2 translate-y-2", "z-10", "rotate-6 -translate-x-2 translate-y-2"][i]}`}><Icon aria-hidden className="size-4 shrink-0 text-brand" />{name}</span>)}
            </div>
            <div className="-mt-1 rounded-[28px] border border-line bg-surface p-5 pt-8 shadow-card">
              <p className="ml-auto w-fit max-w-[80%] rounded-3xl bg-brand-tint px-4 py-2.5">Vous livrez à domicile ?</p>
              <p className="mt-4 text-[17px] leading-relaxed">Oui, dans tout Niamey à partir de 5&nbsp;000&nbsp;F d&apos;achat. La livraison coûte 1&nbsp;000&nbsp;F et prend environ une heure.</p>
              <p className="mt-1 text-sm text-muted underline decoration-line-strong underline-offset-4">Source : livraison.docx</p>
              <div aria-hidden className="mt-6 flex items-center justify-between rounded-full border border-line-strong/50 py-1.5 pl-5 pr-1.5 text-muted">Votre question<span className="grid size-9 place-items-center rounded-full bg-brand text-white"><ArrowUp className="size-5" /></span></div>
            </div>
            <figcaption className="mt-3 text-center text-sm text-muted">Exemple avec une boulangerie imaginaire</figcaption>
          </figure>
        </section>
        <section aria-labelledby="etapes" className="border-t border-line bg-canvas">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <h2 id="etapes" className="text-[28px] font-bold leading-tight sm:text-[34px]">En ligne en trois étapes</h2>
            <ol className="mt-7 grid gap-x-10 gap-y-7 md:grid-cols-3">
              {STEPS.map(([title, text], i) => <li key={title} className="border-t-2 border-brand pt-4"><p className="text-xl font-bold">{i + 1}. {title}</p><p className="mt-1.5 text-muted">{text}</p></li>)}
            </ol>
          </div>
        </section>
      </main>
    </div>
  );
}
