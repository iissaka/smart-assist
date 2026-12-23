import type { Locale } from "./locales";

const fr = {
  online: "En ligne", role: "Votre conseiller IA", you_are_here: "Vous êtes ici", you_are_at: "Vous êtes à", where_title: "Où êtes-vous ?", position_found: "Position trouvée", precision: "Précision", vague: "Position approximative : un téléphone la donne bien mieux qu'un ordinateur.", not_here: "Ce n'est pas ici ?", tap_map: "Touchez la carte là où vous êtes.", position_manual: "Position indiquée par vous.", use_gps: "Reprendre ma position réelle", allow_position: "Autorisez la localisation : je vous situe et je vous montre le point Airtel le plus proche.",
  help_title: "Comment puis-je vous aider ?", menu: "Ouvrir le menu", close: "Fermer", hide_menu: "Masquer le menu", history: "Conversations", today: "Aujourd'hui", week: "7 derniers jours", older: "Plus ancien", no_history: "Vos conversations apparaîtront ici.", erase_chat: "Supprimer la conversation", erase_sure: "Supprimer ?", copy_answer: "Copier la réponse", copied_answer: "Réponse copiée", my_position: "Ma position", enlarge_map: "Agrandir la carte", related: "Questions liées",
  home: "Retour au menu", visit_done: "Votre visite est terminée.", visit_expired: "Cette demande a expiré. Commencez une nouvelle conversation si besoin.", visit_withdrawn: "Votre demande est annulée. L'agence n'y a plus accès.",
  nearest: "Point de service le plus proche", sent_title: "Votre demande est prête !", sent_ref: "Voici votre référence de visite", copy: "Copier la référence", copied: "Référence copiée",
  nav_advisor: "Conseiller IA", nav_demo: "Guide de démo", nav_privacy: "Vos données",
 
  input_label: "Votre message", input_placeholder: "Écrivez votre message…", send: "Envoyer", no_secret: "N'écrivez jamais votre code PIN, un OTP ou un mot de passe.",
  thinking: "Le conseiller prépare sa réponse", you: "Vous", advisor: "Conseiller", new_chat: "Nouvelle conversation", retry: "Réessayer",
  source: "Source", validated_on: "mise à jour le", step: "Étape", of: "sur", loading: "Chargement…",
 
 
  find_label: "Quartier, ville ou adresse", find: "Chercher", use_position: "Utiliser ma position", position_note: "Votre téléphone vous demandera l'autorisation. Votre position sert seulement à trouver les points proches : seul le nom du quartier est gardé.",
  locate_me: "Activer ma localisation", locating: "Localisation en cours…", shared_position: "J'ai partagé ma position",
  geo_denied: "La localisation est refusée. Autorisez-la dans les réglages du navigateur (icône à gauche de l'adresse), ou écrivez simplement votre quartier.",
  geo_unavailable: "Votre position est introuvable pour l'instant. Activez la localisation de l'appareil (GPS du téléphone, ou Paramètres puis Confidentialité sur Windows) et réessayez.",
  geo_insecure: "Le navigateur bloque la localisation sur cette adresse. Ouvrez le lien sécurisé (https), ou écrivez votre quartier.",
  geo_unsupported: "Ce navigateur ne sait pas donner votre position. Écrivez votre quartier.",
  position_denied: "Position indisponible. Indiquez votre quartier à la place.", unrecognized: "Nous ne reconnaissons pas ce lieu. Voici tous les points de service. Essayez aussi :",
  none_nearby: "Aucun point de service à moins de 80 km. Voici tous les points connus.", near: "Près de", your_position: "Votre position",
  choose: "Choisir ce point", directions: "Itinéraire", walk: "à pied", drive: "en voiture", is_near: "Proche", is_far: "Loin", phone: "Téléphone",
  service_ok: "Traite votre demande", service_no: "Ne traite pas cette demande", no_case: "Ne peut pas recevoir de demande", more: "Afficher plus de points", hours: "Horaires", exceptions: "Jours particuliers",
  open_until: "Ouvert jusqu'à", closed_opens: "Fermé, ouvre", closed: "Fermé", today_at: "aujourd'hui à", at: "à", hours_unknown: "Horaires inconnus", hours_unknown_hint: "Vérifiez avant de vous déplacer.", usually_closed_at: "Ferme en général à", opening_unknown: "Heure d'ouverture à confirmer",
  verified_on: "Horaires vérifiés le", stale: "Vérification ancienne, à confirmer", unverified: "Horaires non vérifiés", unconfirmed_closure: "Fermeture signalée aujourd'hui, non confirmée",
  closed_day: "Fermé", unconfirmed: "non confirmé", map_label: "Carte des points de service proches",
  review_said: "Ce que vous avez déclaré", review_words: "Vos mots", review_explained: "Ce que le conseiller vous a expliqué", review_steps: "Étapes que vous avez faites", review_check: "Ce qui reste à vérifier", review_agent: "Ce que seul un agent habilité peut confirmer",
  review_nothing: "Rien de particulier",
  reference: "Référence", show_agent: "À présenter à l'agent", qr_alt: "QR code de votre demande",
  points_title: "Points de service", points_intro: "Trouvez un point adapté. Les horaires non vérifiés sont signalés.", all_services: "Tous les services", service: "Service recherché",
  expires_on: "Valable jusqu'au",
  feedback: "Votre avis", feedback_q: "Comment s'est passée votre visite ?", feedback_thanks: "Merci pour votre avis.", stars: "sur 5",
  data_title: "Vos données", withdraw: "Annuler ma demande", withdraw_note: "L'agence n'a plus accès à votre demande et le résumé transmis est effacé.", erase: "Tout supprimer", erase_note: "La demande et la conversation sont effacées.",
  confirm: "Confirmer", cancel: "Annuler",
  err_generic: "Une erreur est survenue. Réessayez.", err_rate: "Trop de tentatives. Patientez quelques minutes.", err_not_found: "Référence ou code incorrect.", err_offline: "Connexion impossible. Vérifiez votre réseau.",
};
export type UiKey = keyof typeof fr;

// À relire par un locuteur natif avant tout usage réel.
const ha: Record<UiKey, string> = {
  online: "Yana aiki", role: "Mai ba ku shawara na AI", you_are_here: "Kuna nan", you_are_at: "Kuna a", where_title: "Ina kuke?", position_found: "An samu wurinku", precision: "Daidaito", vague: "Wuri na kusan: waya tana ba da shi fiye da kwamfuta.", not_here: "Ba nan ba ne?", tap_map: "Ku taɓa taswira a inda kuke.", position_manual: "Kun nuna wurin da kanku.", use_gps: "Koma ainihin wurina", allow_position: "Ku ba da izinin wuri: zan gano inda kuke in nuna muku wurin Airtel mafi kusa.",
  help_title: "Ta yaya zan taimaka muku?", menu: "Buɗe jerin zaɓi", close: "Rufe", hide_menu: "Ɓoye jerin zaɓi", history: "Tattaunawa", today: "Yau", week: "Kwanaki 7 da suka wuce", older: "Na da", no_history: "Tattaunawarku za ta bayyana a nan.", erase_chat: "Goge tattaunawa", erase_sure: "A goge?", copy_answer: "Kwafi amsa", copied_answer: "An kwafi amsa", my_position: "Wurina", enlarge_map: "Faɗaɗa taswira", related: "Tambayoyi masu alaƙa",
  home: "Koma farko", visit_done: "An gama ziyararku.", visit_expired: "Lokacin wannan buƙata ya ƙare. Ku fara sabuwar tattaunawa idan kuna bukata.", visit_withdrawn: "An soke buƙatarku. Ofis ba ya ganin ta.",
  nearest: "Wurin hidima mafi kusa", sent_title: "Buƙatarku ta shirya!", sent_ref: "Ga lambar shaidar ziyararku", copy: "Kwafi lambar shaida", copied: "An kwafi lambar shaida",
  nav_advisor: "Mai ba da shawara", nav_demo: "Jagorar gwaji", nav_privacy: "Bayananku",
 
  input_label: "Saƙonku", input_placeholder: "Ku rubuta saƙonku…", send: "Aika", no_secret: "Kada ku taɓa rubuta PIN, OTP ko kalmar sirri.",
  thinking: "Mai ba da shawara yana shirya amsa", you: "Ku", advisor: "Mai ba da shawara", new_chat: "Sabuwar tattaunawa", retry: "Sake gwadawa",
  source: "Tushe", validated_on: "an sabunta a", step: "Mataki", of: "cikin", loading: "Ana lodi…",
 
 
  find_label: "Unguwa, birni ko adireshi", find: "Nema", use_position: "Yi amfani da wurina", position_note: "Wayarku za ta nemi izini. Ana amfani da wurinku don nemo wurare na kusa kawai: sunan unguwa kaɗai ake adanawa.",
  locate_me: "Kunna wurina", locating: "Ana neman wurinku…", shared_position: "Na raba wurina",
  geo_denied: "An ƙi raba wuri. Ku ba da izini a saitunan burauza (alamar da ke gefen adireshi), ko ku rubuta unguwarku kawai.",
  geo_unavailable: "Ba a samu wurinku yanzu ba. Ku kunna GPS na waya ku sake gwadawa, ko ku rubuta unguwarku.",
  geo_insecure: "Burauza ta hana raba wuri a wannan adireshi. Ku buɗe mahaɗin tsaro (https), ko ku rubuta unguwarku.",
  geo_unsupported: "Wannan burauza ba ta iya ba da wurinku. Ku rubuta unguwarku.",
  position_denied: "Ba a samu wurinku ba. Ku rubuta unguwarku.", unrecognized: "Ba mu gane wannan wurin ba. Ga dukkan wuraren hidima. Ku gwada kuma:",
  none_nearby: "Babu wurin hidima a cikin kilomita 80. Ga dukkan wuraren da muka sani.", near: "Kusa da", your_position: "Wurinku",
  choose: "Zaɓi wannan wuri", directions: "Hanya", walk: "da ƙafa", drive: "da mota", is_near: "Kusa", is_far: "Nesa", phone: "Waya",
  service_ok: "Yana yin hidimar da kuke nema", service_no: "Ba ya yin wannan hidimar", no_case: "Ba zai iya karɓar buƙata ba", more: "Nuna ƙarin wurare", hours: "Lokutan aiki", exceptions: "Ranaku na musamman",
  open_until: "A buɗe har", closed_opens: "A rufe, za a buɗe", closed: "A rufe", today_at: "yau da", at: "da", hours_unknown: "Ba a san lokutan aiki ba", hours_unknown_hint: "Ku tabbatar kafin ku tafi.", usually_closed_at: "Yawanci ana rufewa da", opening_unknown: "A tabbatar da lokacin buɗewa",
  verified_on: "An tabbatar da lokuta a", stale: "An daɗe da tabbatarwa, a sake dubawa", unverified: "Ba a tabbatar da lokuta ba", unconfirmed_closure: "An ce a rufe yau, ba a tabbatar ba",
  closed_day: "A rufe", unconfirmed: "ba a tabbatar ba", map_label: "Taswirar wuraren hidima na kusa",
  review_said: "Abin da kuka faɗa", review_words: "Kalmominku", review_explained: "Abin da aka bayyana muku", review_steps: "Matakan da kuka yi", review_check: "Abin da ya rage a duba", review_agent: "Abin da ma'aikaci mai izini kaɗai zai iya tabbatarwa",
  review_nothing: "Babu wani abu",
  reference: "Lambar shaida", show_agent: "Ku nuna wa ma'aikaci", qr_alt: "Lambar QR ta buƙatarku",
  points_title: "Wuraren hidima", points_intro: "Ku nemo wurin da ya dace. Ana nuna lokutan da ba a tabbatar ba.", all_services: "Dukkan hidimomi", service: "Hidimar da ake nema",
  expires_on: "Yana aiki har",
  feedback: "Ra'ayinku", feedback_q: "Yaya ziyararku ta kasance?", feedback_thanks: "Na gode da ra'ayinku.", stars: "cikin 5",
  data_title: "Bayananku", withdraw: "Soke buƙatata", withdraw_note: "Ofis ba zai ƙara ganin buƙatarku ba, kuma za a goge taƙaitaccen bayanin.", erase: "Goge komai", erase_note: "Za a goge buƙatar da tattaunawar.",
  confirm: "Tabbatar", cancel: "Soke",
  err_generic: "An samu matsala. Ku sake gwadawa.", err_rate: "Kun gwada sau da yawa. Ku jira 'yan mintuna.", err_not_found: "Lambar shaida ko lambar bayanai ba daidai ba ce.", err_offline: "Babu haɗi. Ku duba sadarwarku.",
};
export const UI: Record<Locale, Record<UiKey, string>> = { fr, ha };
