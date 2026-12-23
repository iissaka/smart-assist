import { config } from "@/server/config";

export const metadata = { title: "Vos données" };

export default function Page() {
  return (
    <article lang="fr" className="max-w-[68ch] space-y-5">
      <h1 className="text-[28px] font-bold leading-tight sm:text-[34px]">Vos données</h1>
      <p>N&apos;écrivez jamais votre code PIN, un OTP ou un mot de passe. Votre nom, votre numéro et votre pièce d&apos;identité ne sont pas nécessaires ici : l&apos;agent les vérifiera sur place.</p>
      <h2 className="text-xl font-bold">Ce qui est enregistré</h2>
      <p>Vos messages, vos réponses et le point de service choisi. Les numéros de téléphone, codes et identifiants repérés sont masqués avant l&apos;enregistrement. Si vous autorisez la localisation, elle est demandée dès l&apos;ouverture et suit vos déplacements tant que la page est ouverte. Votre position sert seulement à trouver les points proches : elle n&apos;est pas enregistrée, seul le nom du quartier le plus proche l&apos;est.</p>
      <h2 className="text-xl font-bold">Ce qui est transmis à l&apos;agence</h2>
      <p>Quand vous choisissez un point de service, un résumé de votre demande lui est envoyé. Rien ne part avant ce choix, et l&apos;historique de la conversation n&apos;est pas transmis à l&apos;agence. Seuls les agents du point choisi et l&apos;administration du service y ont accès. Le QR code ne contient aucune donnée personnelle.</p>
      <h2 className="text-xl font-bold">Carte</h2>
      <p>Le fond de carte vient d&apos;OpenStreetMap. Notre serveur le demande à votre place : votre appareil ne contacte pas ce service.</p>
      <h2 className="text-xl font-bold">Intelligence artificielle</h2>
      <p>L&apos;IA fonctionne sur nos serveurs, sans fournisseur extérieur. Quand elle comprend mal une demande, la phrase, masquée et sans lien avec vous, peut être relue par l&apos;administration pour l&apos;améliorer. Une phrase retenue pour l&apos;apprentissage n&apos;est plus rattachée à vous et reste dans l&apos;IA.</p>
      <h2 className="text-xl font-bold">Durée de conservation</h2>
      <p>Un dossier sans visite expire après {config.caseExpiryDays} jours. Le contenu d&apos;un dossier clôturé est effacé après {config.caseRetentionDays} jours, une conversation après {config.conversationRetentionDays} jours d&apos;inactivité. Vous pouvez annuler votre demande ou tout supprimer à tout moment, sous votre référence de visite dans la conversation. Les autres conversations se suppriment avec la corbeille, dans le menu de gauche.</p>
    </article>
  );
}
