import type { L } from "@/i18n/locales";

/** Messages fixes du conseiller. Les informations métier viennent des documents, pas d'ici. */
export const COPY = {
  greeting: {
    fr: "Bonjour ! Décrivez-moi votre besoin avec vos mots : carte SIM, Airtel Money, forfait, eSIM, réseau… Je vous réponds ou je prépare votre passage en point de service.",
    ha: "Sannu! Ku bayyana mini buƙatarku da kalmominku: katin SIM, Airtel Money, kunshin data, eSIM, sadarwa… Zan amsa muku ko in shirya ziyararku zuwa wurin hidima.",
  },
  bye: { fr: "Au revoir, et à bientôt. Cette conversation reste ouverte si vous en avez besoin.", ha: "Sai an jima. Wannan tattaunawa tana nan idan kuna buƙata." },
  who: {
    fr: "Je suis un conseiller virtuel, pas un humain. Je vous aide pour votre ligne, Airtel Money, les forfaits et le réseau. Je n'ai accès à aucun compte. S'il faut un agent, je vous montre les points les plus proches.",
    ha: "Ni mai ba da shawara ne na kwamfuta, ba mutum ba. Ina taimaka muku kan layinku, Airtel Money, kunshi da sadarwa. Ba ni da damar ganin asusu. Idan ana buƙatar ma'aikaci, zan nuna muku wurare mafi kusa.",
  },
  upset: {
    fr: "Désolé, je n'ai pas été à la hauteur. Dites-moi en quelques mots ce qui bloque, par exemple « j'ai perdu ma SIM », ou choisissez un sujet.",
    ha: "Ku yi haƙuri, ban taimaka yadda ya kamata ba. Ku faɗa mini matsalar a taƙaice, misali \"na rasa SIM\", ko ku zaɓi batu.",
  },
  ready: { fr: "Je vous écoute. Qu'est-ce qui vous arrive ?", ha: "Ina sauraronku. Me ya faru?" },
  thanks: { fr: "Avec plaisir. Autre chose ?", ha: "Babu komai. Akwai wani abu kuma?" },
  clarify: {
    fr: "Je veux être sûr de bien comprendre. Votre demande concerne plutôt :",
    ha: "Ina so in tabbatar na fahimta. Buƙatarku ta shafi:",
  },
  offTopic: {
    fr: "Là-dessus, je ne peux pas vous aider : je m'occupe de votre ligne, d'Airtel Money, des forfaits et du réseau.",
    ha: "A kan wannan, ba zan iya taimaka muku ba: ina kula da layinku, Airtel Money, kunshi da sadarwa.",
  },
  noInfo: {
    fr: "Je n'ai pas d'information validée sur ce point, et je préfère ne pas inventer. Un agent pourra vous répondre avec certitude.",
    ha: "Ba ni da tabbataccen bayani a kan wannan, kuma ba na so in ƙirƙira. Ma'aikaci zai iya ba ku amsa ta gaskiya.",
  },
  askArea: {
    fr: "Pour vous montrer les points de service les plus proches, j'ai besoin de savoir où vous êtes. Activez votre localisation, ou écrivez votre quartier.",
    ha: "Don in nuna muku wuraren hidima mafi kusa, ina buƙatar sanin inda kuke. Ku kunna wurinku, ko ku rubuta unguwarku.",
  },
  areaIfWanted: {
    fr: "Si vous voulez en parler à un agent, activez votre localisation ou écrivez votre quartier : je vous montre les points les plus proches.",
    ha: "Idan kuna so ku yi magana da ma'aikaci, ku kunna wurinku ko ku rubuta unguwarku: zan nuna muku wurare mafi kusa.",
  },
  areaUnknown: {
    fr: "Je ne reconnais pas ce lieu. Activez votre localisation, ou écrivez un quartier ou une ville proche, par exemple :",
    ha: "Ban gane wannan wuri ba. Ku kunna wurinku, ko ku rubuta wata unguwa ko birni na kusa, misali:",
  },
  areaUnknownHere: { fr: "Je ne reconnais pas ce lieu, je me sers donc de votre position.", ha: "Ban gane wannan wuri ba, don haka ina amfani da wurinku." },
  pointsAgain: { fr: "Voici de nouveau les points proches. Lequel vous convient ?", ha: "Ga wuraren da ke kusa kuma. Wanne ya dace da ku?" },
  noPoint: { fr: "Je ne connais pas encore de point de service qui puisse traiter cette demande.", ha: "Ban san wurin hidima da zai iya yin wannan ba tukuna." },
  didItHelp: { fr: "Est-ce que cela vous aide ? Sinon, je vous oriente vers un agent.", ha: "Wannan ya taimaka muku? Idan bai isa ba, zan tura ku wurin ma'aikaci." },
  solved: { fr: "Parfait, je suis content que ce soit réglé. Je reste là si besoin.", ha: "Madalla, na ji daɗi da aka warware. Ina nan idan kuna buƙata." },
  declined: {
    fr: "Pas de souci, rien n'a été transmis. Vous pouvez me poser une autre question ou reprendre plus tard.",
    ha: "Babu matsala, ba a tura komai ba. Kuna iya yin wata tambaya ko ku dawo daga baya.",
  },
  submitted: {
    fr: "Votre demande est prête pour ce point. À votre arrivée, montrez cette référence ou ce QR code : vous n'aurez pas à tout réexpliquer.",
    ha: "Buƙatarku ta shirya don wannan wuri. Idan kun isa, ku nuna wannan lamba ko lambar QR: ba sai kun sake bayyana komai ba.",
  },
  alreadySubmitted: {
    fr: "Votre demande est déjà transmise. Je peux encore répondre à une question, mais pour un nouveau besoin, ouvrez une nouvelle conversation.",
    ha: "An riga an tura bayananku. Har yanzu zan iya amsa tambaya, amma don wata sabuwar buƙata, ku buɗe sabuwar tattaunawa.",
  },
  redactedSecret: {
    fr: "J'ai masqué un code dans votre message : il n'a pas été conservé. Ne communiquez jamais votre PIN, un OTP ou un mot de passe, ni ici ni à un agent. Si vous l'avez déjà partagé avec quelqu'un, changez-le.",
    ha: "Na ɓoye wata lamba a saƙonku: ba a adana ta ba. Kada ku taɓa ba da PIN, OTP ko kalmar sirri, a nan ko ga ma'aikaci. Idan kun riga kun ba wani, ku canza ta.",
  },
  redactedNumber: {
    fr: "J'ai masqué le numéro dans votre message : je n'en ai pas besoin ici. L'agent vous le demandera sur place si nécessaire.",
    ha: "Na ɓoye lambar da ke cikin saƙonku: ba na buƙatarta a nan. Ma'aikaci zai tambaye ku idan ya zama dole.",
  },
  resume: { fr: "Reprenons.", ha: "Mu ci gaba." },
} satisfies Record<string, L>;
export type CopyKey = keyof typeof COPY;

export const REPLIES = {
  seeAgent: { fr: "Voir un agent", ha: "Ganin ma'aikaci" },
  repair: { fr: "Dépanner ma ligne", ha: "Gyara layina" },
  notNow: { fr: "Pas maintenant", ha: "Ba yanzu ba" },
  simpler: { fr: "Expliquer plus simplement", ha: "Bayyana mini da sauƙi" },
  helped: { fr: "Oui, merci", ha: "Eh, na gode" },
  stepSolved: { fr: "Ça fonctionne maintenant", ha: "Yana aiki yanzu" },
  stepNext: { fr: "Fait, toujours le problème", ha: "Na yi, matsalar tana nan" },
  stepSkip: { fr: "Je ne peux pas faire cette étape", ha: "Ba zan iya yin wannan matakin ba" },
} satisfies Record<string, L>;

export interface NearbyFacts { place: string | null; shared: boolean; count: number; farKm: number | null; vague: boolean }
/** Message qui accompagne la liste des points proches. */
export const nearbyText = ({ place, shared, count, farKm, vague }: NearbyFacts): L => {
  const fr: string[] = [], ha: string[] = [];
  if (shared) {
    fr.push(place ? `Je vous situe près de ${place}.` : "J'ai trouvé votre position.");
    ha.push(place ? `Kuna kusa da ${place}.` : "Na sami wurinku.");
  }
  if (vague) {
    fr.push("Votre appareil donne une position approximative : si ce n'est pas le bon endroit, écrivez votre quartier.");
    ha.push("Na'urarku ta ba da wuri na kusan: idan ba daidai ba ne, ku rubuta unguwarku.");
  }
  if (farKm !== null) {
    fr.push(`Je ne connais aucun point de service à moins de 80 km. Le plus proche est à ${farKm.toLocaleString("fr-FR")} km.`);
    ha.push(`Ban san wurin hidima a cikin kilomita 80 ba. Mafi kusa yana da nisan kilomita ${farKm.toLocaleString("fr-FR")}.`);
  } else {
    const near = shared || !place ? "" : place;
    fr.push(count > 1 ? `Voici les ${count} points les plus proches${near && ` de ${near}`}.` : `Voici le point le plus proche${near && ` de ${near}`}.`);
    ha.push(count > 1 ? `Ga wurare ${count} mafi kusa${near && ` da ${near}`}.` : `Ga wuri mafi kusa${near && ` da ${near}`}.`);
  }
  fr.push(count > 1 ? "Choisissez celui qui vous convient : j'y envoie votre demande." : "Si vous le choisissez, j'y envoie votre demande.");
  ha.push(count > 1 ? "Ku zaɓi wanda ya dace da ku: zan tura buƙatarku can." : "Idan kun zaɓe shi, zan tura buƙatarku can.");
  return { fr: fr.join(" "), ha: ha.join(" ") };
};
