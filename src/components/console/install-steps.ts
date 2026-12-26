import type { View } from "./views";

/** Parcours d'installation d'un chat d'entreprise, dans l'ordre. */
export const INSTALL: { view: View; label: string; title: string }[] = [
  { view: "fichiers", label: "Fichiers", title: "Déposer un fichier" },
  { view: "apparence", label: "Apparence", title: "Ajouter le logo ou le contact" },
  { view: "acces", label: "Gérant", title: "Créer le compte du gérant" },
  { view: "abonnement", label: "Abonnement", title: "Enregistrer l'abonnement" },
  { view: "partager", label: "Lien", title: "Remettre le lien" },
];

/** Étapes faites, dans l'ordre de INSTALL. */
export function installDone(x: { files: number; hasLogo: boolean; contact: string | null; owners: number; hasSubscription: boolean; chats: number }): boolean[] {
  return [x.files > 0, x.hasLogo || !!x.contact?.trim(), x.owners > 0, x.hasSubscription, x.chats > 0];
}
