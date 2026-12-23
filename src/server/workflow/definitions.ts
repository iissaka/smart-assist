import type { L } from "@/i18n/locales";

export const DOMAIN_CODES = [
  "sim_identification", "sim_lost", "airtel_money", "bundles_recharge", "esim", "connectivity", "products_info", "other",
] as const;
export type DomainCode = (typeof DOMAIN_CODES)[number];
export type Slots = Record<string, string>;

export interface Option {
  value: string;
  label: L;
  /** Appliqué au texte normalisé (minuscules, sans accents). */
  match: RegExp;
  /** Formulation reprise dans le dossier : une déclaration du client, jamais un fait établi. */
  declared: L;
  /** Indice assez sûr pour être lu dans la première phrase du client. */
  hint?: RegExp;
}
/** `when` : la question n'est posée que si elle change la réponse. */
export interface Question { id: string; text: L; options: Option[]; when?: (s: Slots) => boolean }
/** Conclusion tirée des réponses du client. `agent` : un agent est indispensable. `maybe` : la réponse peut suffire. */
export interface Advice { say?: L; doc?: string; caveat?: boolean; next: "agent" | "maybe"; repair?: boolean }
export interface ChecklistItem { label: string; required: boolean; agentOnly: boolean }
export interface Domain {
  code: DomainCode;
  ack: L;
  questions: Question[];
  /** Le parcours choisit la conclusion selon les réponses ; le document validé fournit le contenu. */
  advise: (s: Slots) => Advice;
  guideSlug?: string;
  /** Étapes utiles de la procédure, dans l'ordre. null : elle ne sert à rien dans ce cas. */
  guideSteps?: (s: Slots) => number[] | null;
  caveat?: L;
  toVerify: L[];
  agentOnly: L[];
  recommendedAction: string;
  checklist: ChecklistItem[];
  priority?: (s: Slots) => { level: "elevated" | "high"; reason: string } | null;
}

const UNSURE = /\b(sais pas|sait pas|pas sur|aucune idee|me souviens plus|souviens pas|rappelle plus|ban sani|ban tuna|ban tabbata)\b/;
const NO = /^(non|no|nn|nan|a'a|aa|babu|jamais)\b|\b(n'a pas|n'ai pas|pas du tout|aucun|aucune|rien demande|ba a nema|ba ni da)\b/;
const YES = /^(oui|ouais|yes|ok|eh|ehh|i|na'am|e)\b|\b(bien sur|tout a fait|exact|ina da|an nema)\b/;

const yesNo = (id: string, text: L, yes: L, no: L, unsure: L, extra: { when?: Question["when"]; hintNo?: RegExp } = {}): Question => ({
  id, text, when: extra.when,
  options: [
    { value: "unsure", label: { fr: "Je ne sais pas", ha: "Ban sani ba" }, match: UNSURE, declared: unsure },
    { value: "no", label: { fr: "Non", ha: "A'a" }, match: NO, declared: no, hint: extra.hintNo },
    { value: "yes", label: { fr: "Oui", ha: "Eh" }, match: YES, declared: yes },
  ],
});

const GUIDE_DONE: L = {
  fr: "Nous avons essayé ce qui peut l'être à distance. Un agent doit maintenant tester la carte et la ligne.",
  ha: "Mun gwada abin da za a iya daga nesa. Yanzu sai ma'aikaci ya gwada katin da layin.",
};

const COMMON_CHECKS: ChecklistItem[] = [
  { label: "Lire le résumé et le confirmer avec le client en une phrase", required: true, agentOnly: false },
];

export const DOMAINS: Record<DomainCode, Domain> = {
  sim_identification: {
    code: "sim_identification",
    ack: {
      fr: "Vous faites bien de vouloir vérifier. Quelques questions rapides, et je vous dis où vous en êtes.",
      ha: "Kun yi daidai da kuke son tabbatarwa. Ga 'yan tambayoyi kaɗan, sannan zan gaya muku halin da kuke ciki.",
    },
    questions: [
      {
        id: "acquisition",
        text: { fr: "Où avez-vous obtenu cette carte SIM ?", ha: "A ina kuka sami wannan katin SIM?" },
        options: [
          { value: "street", label: { fr: "Vendeur ambulant", ha: "Mai sayarwa a titi" }, match: /\b(ambulant|vendeur|rue|trottoir|(?:au|du|le) marche|bord de|titi|kasuwa|talla|mai sayarwa)\b/, declared: { fr: "Carte SIM achetée auprès d'un vendeur ambulant", ha: "An sayi katin SIM a hannun mai sayarwa a titi" } },
          { value: "agency", label: { fr: "Agence ou point agréé", ha: "Ofis ko wurin hidima" }, match: /\b(agence|point agree|officiel|ofis|ofishi)\b/, declared: { fr: "Carte SIM obtenue en agence ou en point agréé", ha: "An sami katin SIM a ofis ko wurin hidima" } },
          { value: "shop", label: { fr: "Boutique", ha: "Shago" }, match: /\b(boutique|magasin|kiosque|shago|kanti)\b/, declared: { fr: "Carte SIM achetée dans une boutique", ha: "An sayi katin SIM a shago" } },
          { value: "relative", label: { fr: "Un proche", ha: "Ɗan'uwa ko aboki" }, match: /\b(proche|ami|amie|frere|soeur|parent|cousin|mari|femme|pere|mere|aboki|dan'uwa|yar'uwa|iyaye)\b/, declared: { fr: "Carte SIM donnée ou prêtée par un proche", ha: "Ɗan'uwa ko aboki ne ya ba da katin SIM" } },
        ],
      },
      yesNo("id_requested",
        { fr: "Au moment de l'achat, vous a-t-on demandé votre pièce d'identité ?", ha: "Lokacin da kuka saya, an nemi katin shaidarku?" },
        { fr: "Sa pièce d'identité a été demandée à l'achat", ha: "An nemi katin shaida lokacin saye" },
        { fr: "Aucune pièce d'identité n'a été demandée à l'achat", ha: "Ba a nemi katin shaida lokacin saye ba" },
        { fr: "Ne sait plus si une pièce d'identité a été demandée", ha: "Ba a tuna ko an nemi katin shaida ba" }),
      {
        id: "line_works",
        text: { fr: "La ligne fonctionne-t-elle aujourd'hui ?", ha: "Layin yana aiki yanzu?" },
        options: [
          { value: "partly", label: { fr: "Par moments", ha: "Wani lokaci" }, match: /\b(parfois|moments?|partiellement|coupe|wani lokaci|lokaci lokaci)\b/, declared: { fr: "La ligne fonctionne par moments", ha: "Layin yana aiki wani lokaci" } },
          { value: "no", label: { fr: "Non", ha: "A'a" }, match: /^(non|a'a|aa)\b|\b(marche pas|fonctionne pas|marche plus|fonctionne plus|ba ya aiki|baya aiki)\b/, declared: { fr: "La ligne ne fonctionne pas", ha: "Layin ba ya aiki" } },
          { value: "yes", label: { fr: "Oui", ha: "Eh" }, match: /^(oui|eh|ehh|i)\b|\b(marche|fonctionne|yana aiki)\b/, declared: { fr: "La ligne fonctionne", ha: "Layin yana aiki" } },
        ],
      },
      yesNo("has_id",
        { fr: "Avez-vous une pièce d'identité à votre nom, en cours de validité ? Ne m'envoyez ni son numéro ni sa photo.", ha: "Kuna da katin shaida mai sunanku wanda bai ƙare ba? Kada ku aiko mini da lambarsa ko hotonsa." },
        { fr: "Dit disposer d'une pièce d'identité valide à son nom", ha: "Yana da katin shaida mai sunansa wanda bai ƙare ba" },
        { fr: "Dit ne pas avoir de pièce d'identité valide à son nom", ha: "Ba shi da katin shaida mai sunansa wanda bai ƙare ba" },
        { fr: "Ne sait pas si sa pièce d'identité est valide", ha: "Bai san ko katin shaidarsa yana aiki ba" }),
    ],
    advise: (s) => {
      if (s.has_id === "no") return { next: "maybe", doc: "documents-visite", say: {
        fr: "Commencez par votre pièce d'identité. Sans pièce valide à votre nom, un agent ne pourra sans doute pas mettre la ligne à votre nom. Inutile de vous déplacer avant de l'avoir.",
        ha: "Ku fara da katin shaidarku. Idan babu katin shaida mai aiki da sunanku, mai yiwuwa ma'aikaci ba zai iya sa layin a sunanku ba. Ba lallai ku je ofis kafin ku same shi ba.",
      } };
      if (s.line_works === "no" || s.line_works === "partly") return { next: "maybe", repair: true, say: s.id_requested === "yes" ? {
        fr: "On vous a demandé votre pièce à l'achat : c'est bon signe pour le nom. Le vrai souci, c'est la ligne qui marche mal. Je peux vous aider à la dépanner maintenant.",
        ha: "An nemi katin shaidarku lokacin saye: alama ce mai kyau game da suna. Ainihin matsalar ita ce layin da ba ya aiki sosai. Zan iya taimaka muku ku gyara shi yanzu.",
      } : {
        fr: "Il y a deux sujets : le nom de la ligne, qu'un agent doit vérifier, et la ligne qui marche mal. Je peux déjà vous aider à la dépanner maintenant.",
        ha: "Akwai abubuwa biyu: sunan layin, wanda ma'aikaci zai duba, da layin da ba ya aiki sosai. Zan iya taimaka muku ku gyara shi yanzu.",
      } };
      if (s.acquisition === "relative") return { next: "agent", doc: "changer-titulaire", caveat: true, say: {
        fr: "Comme un proche vous a donné cette carte, la ligne est probablement à son nom, pas au vôtre.",
        ha: "Tun da ɗan'uwa ko aboki ne ya ba ku katin, mai yiwuwa layin yana da sunansa, ba naku ba.",
      } };
      if (s.id_requested === "yes" && s.acquisition !== "street") return { next: "maybe", say: {
        fr: "D'après vos réponses, rien d'inquiétant : on vous a demandé votre pièce d'identité, la ligne fonctionne et votre pièce est valide. Vous n'avez pas besoin de vous déplacer. Je ne vois pas le nom enregistré : si vous voulez une certitude, un agent peut le vérifier.",
        ha: "Bisa ga amsoshinku, babu abin damuwa: an nemi katin shaidarku, layin yana aiki kuma katin shaidarku bai ƙare ba. Ba sai kun je ofis ba. Ba na ganin sunan da aka yi rajista: idan kuna son tabbaci, ma'aikaci zai iya dubawa.",
      } };
      if (s.id_requested === "yes") return { next: "maybe", say: {
        fr: "On vous a demandé votre pièce, c'est bon signe. Mais un vendeur ambulant n'est pas une agence : l'enregistrement n'a peut-être pas été terminé. Ce n'est pas urgent, votre ligne marche. Une vérification vous éviterait un souci le jour où vous perdrez la carte.",
        ha: "An nemi katin shaidarku, alama ce mai kyau. Amma mai sayarwa a titi ba ofis ba ne: mai yiwuwa ba a kammala rajistar ba. Ba gaggawa ba ce, layinku yana aiki. Dubawa za ta kare ku daga matsala idan katin ya ɓace.",
      } };
      return { next: "agent", doc: "sim-identification", caveat: true, say: s.id_requested === "no" ? {
        fr: "Personne ne vous a demandé de pièce d'identité à l'achat. Il est donc possible que la ligne soit enregistrée à un autre nom que le vôtre.",
        ha: "Babu wanda ya nemi katin shaidarku lokacin saye. Saboda haka, mai yiwuwa an yi wa layin rajista da wani suna ba naku ba.",
      } : {
        fr: "Comme vous n'êtes pas sûr qu'on vous ait demandé une pièce d'identité, il y a un doute sur le nom enregistré.",
        ha: "Tun da ba ku tabbata an nemi katin shaida ba, akwai shakku game da sunan da aka yi rajista.",
      } };
    },
    caveat: {
      fr: "Je ne peux pas savoir à quel nom cette ligne est enregistrée : je n'ai accès à aucun fichier de l'opérateur. Seul un agent habilité peut le vérifier, avec ses outils officiels. Je vous conseille de passer dans un point de service agréé.",
      ha: "Ba zan iya sanin sunan da aka yi wa layin rajista ba: ba ni da damar ganin bayanan kamfanin. Ma'aikaci mai izini ne kawai zai iya dubawa da kayan aikinsa na hukuma. Ina ba ku shawarar zuwa wurin hidima mai izini.",
    },
    toVerify: [
      { fr: "Identité du client, sur présentation de l'original de sa pièce", ha: "Shaidar abokin hulɗa, ta hanyar nuna katin shaida na asali" },
      { fr: "Nom sous lequel la ligne est réellement enregistrée", ha: "Sunan da aka yi wa layin rajista a zahiri" },
      { fr: "Possession effective de la carte SIM par le client", ha: "Ko katin SIM yana hannun abokin hulɗa" },
    ],
    agentOnly: [
      { fr: "Consulter le titulaire et le statut de la ligne dans l'outil officiel", ha: "Duba mai layin da matsayinsa a kayan aikin hukuma" },
      { fr: "Décider d'une identification, d'une régularisation ou d'un refus", ha: "Yanke shawara kan rajista, gyara ko ƙi" },
    ],
    recommendedAction: "Vérifier l'identité du client, puis le titulaire de la ligne dans l'outil officiel. Régulariser l'identification si la procédure en vigueur le permet.",
    checklist: [
      ...COMMON_CHECKS,
      { label: "Contrôler l'original de la pièce d'identité", required: true, agentOnly: true },
      { label: "Vérifier que le client détient la carte SIM", required: true, agentOnly: false },
      { label: "Consulter le titulaire de la ligne dans l'outil officiel", required: true, agentOnly: true },
      { label: "Appliquer la procédure d'identification en vigueur et informer le client du résultat", required: true, agentOnly: true },
      { label: "Rappeler de ne jamais partager PIN, OTP ou mot de passe", required: false, agentOnly: false },
    ],
    priority: (s) =>
      s.line_works === "no" ? { level: "elevated", reason: "Le client déclare que sa ligne ne fonctionne pas." }
      : s.line_works === "partly" ? { level: "elevated", reason: "Le client déclare que sa ligne fonctionne par moments." } : null,
  },

  sim_lost: {
    code: "sim_lost",
    ack: { fr: "Je comprends, on s'en occupe tout de suite.", ha: "Na fahimta, za mu yi aiki a kai yanzu." },
    questions: [
      {
        id: "lost_issue",
        text: { fr: "Que s'est-il passé ?", ha: "Me ya faru?" },
        options: [
          { value: "stolen", label: { fr: "Volée", ha: "An sace" }, match: /\b(vol|vole\w*|sace|sata)\b/, declared: { fr: "Déclare sa carte SIM ou son téléphone volé", ha: "An sace katin SIM ko waya" } },
          { value: "lost", label: { fr: "Perdue", ha: "Ta ɓace" }, match: /\b(perdu\w*|perte|egare\w*|bata|bace)\b/, declared: { fr: "Déclare sa carte SIM ou son téléphone perdu", ha: "Katin SIM ko waya ya ɓace" } },
          { value: "blocked", label: { fr: "Bloquée ou abîmée", ha: "An kulle ko ta lalace" }, match: /\b(bloque\w*|puk|verrouille\w*|casse\w*|abime\w*|desactive\w*|suspendu\w*|kulle|lalace)\b/, declared: { fr: "Déclare une carte SIM bloquée ou abîmée", ha: "Katin SIM an kulle shi ko ya lalace" } },
        ],
      },
      yesNo("lost_money",
        { fr: "Utilisez-vous Airtel Money sur cette ligne ?", ha: "Kuna amfani da Airtel Money a wannan layin?" },
        { fr: "Utilise Airtel Money sur cette ligne", ha: "Yana amfani da Airtel Money a layin" },
        { fr: "N'utilise pas Airtel Money sur cette ligne", ha: "Ba ya amfani da Airtel Money a layin" },
        { fr: "Ne sait pas si Airtel Money est actif sur cette ligne", ha: "Bai sani ba ko Airtel Money yana aiki a layin" },
        { when: (s) => s.lost_issue !== "blocked" }),
    ],
    advise: (s) => s.lost_issue === "blocked"
      ? { next: "maybe", doc: "sim-bloquee" }
      : { next: "agent", doc: "sim-perdue", caveat: true, say: s.lost_money === "yes" ? {
          fr: "C'est urgent : votre argent est lié à cette ligne. Faites suspendre la ligne et le compte Airtel Money le plus vite possible.",
          ha: "Wannan gaggawa ce: kuɗinku yana da alaƙa da wannan layin. Ku nemi a dakatar da layin da asusun Airtel Money da wuri.",
        } : {
          fr: "Faites suspendre la ligne rapidement, pour que personne ne l'utilise à votre place.",
          ha: "Ku nemi a dakatar da layin da sauri, don kada wani ya yi amfani da shi a madadinku.",
        } },
    caveat: {
      fr: "Je ne peux pas suspendre la ligne moi-même. Seul un agent habilité peut le faire, après avoir vérifié votre identité.",
      ha: "Ba zan iya dakatar da layin da kaina ba. Ma'aikaci mai izini ne kawai zai iya, bayan ya tabbatar da shaidarku.",
    },
    toVerify: [
      { fr: "Identité du client, sur présentation de l'original de sa pièce", ha: "Shaidar abokin hulɗa, ta hanyar nuna katin shaida na asali" },
      { fr: "Titulaire réel de la ligne", ha: "Ainihin mai layin" },
    ],
    agentOnly: [
      { fr: "Suspendre la ligne ou le compte Airtel Money", ha: "Dakatar da layi ko asusun Airtel Money" },
      { fr: "Remplacer la carte SIM", ha: "Canza katin SIM" },
    ],
    recommendedAction: "Vérifier l'identité et le titulaire, suspendre la ligne si nécessaire, puis remplacer la carte SIM selon la procédure.",
    checklist: [
      ...COMMON_CHECKS,
      { label: "Contrôler l'original de la pièce d'identité", required: true, agentOnly: true },
      { label: "Vérifier le titulaire de la ligne dans l'outil officiel", required: true, agentOnly: true },
      { label: "Suspendre la ligne ou débloquer la carte selon la procédure", required: true, agentOnly: true },
      { label: "Remettre une nouvelle carte SIM si la procédure le permet", required: false, agentOnly: true },
      { label: "Rappeler de ne jamais partager PIN, OTP ou mot de passe", required: true, agentOnly: false },
    ],
    priority: (s) =>
      s.lost_issue !== "blocked" && s.lost_money === "yes" ? { level: "high", reason: "Ligne perdue ou volée avec Airtel Money actif, selon le client." }
      : s.lost_issue === "stolen" ? { level: "high", reason: "Le client déclare un vol." } : { level: "elevated", reason: "Le client déclare ne plus pouvoir utiliser sa ligne." },
  },

  airtel_money: {
    code: "airtel_money",
    ack: {
      fr: "Je vous aide. Une seule règle : ne m'écrivez jamais votre code PIN, un OTP ou un mot de passe.",
      ha: "Zan taimaka muku. Doka ɗaya ce kawai: kada ku taɓa rubuta mini lambar sirri (PIN), OTP ko kalmar sirri.",
    },
    questions: [
      {
        id: "money_issue",
        text: { fr: "De quoi s'agit-il ?", ha: "Mene ne matsalar?" },
        options: [
          { value: "fraud", label: { fr: "Appel ou message suspect", ha: "Kira ko saƙo mai shakku" }, match: /\b(suspect|arnaque\w*|fraude|escroc\w*|vol|vole|volee|zamba|damfara|shakku|se fait passer|dit qu'il est|cadeau|gagne)\b|\b(demande|veut)\b.{0,12}\b(code|pin|otp)\b/, declared: { fr: "Signale un appel, un message ou une opération suspecte", ha: "Ya ba da rahoton kira, saƙo ko ciniki mai shakku" } },
          { value: "wrong_number", label: { fr: "Envoi au mauvais numéro", ha: "Aika zuwa lambar da ba daidai ba" }, match: /\b(mauvais numero|mauvaise personne|trompe|erreur de numero|kuskure|ba daidai)\b/, declared: { fr: "Déclare un envoi au mauvais numéro", ha: "An aika kuɗi zuwa lambar da ba daidai ba" } },
          { value: "pending", label: { fr: "Transaction non aboutie", ha: "Ciniki bai kammala ba" }, match: /\b(attente|pas recu|pas arrive|aboutie?|echoue|debite|rien recu|toujours rien|bai iso|ba a samu|bai kammala)\b/, declared: { fr: "Déclare une transaction non aboutie", ha: "Ciniki bai kammala ba" } },
          { value: "locked", label: { fr: "Code oublié ou bloqué", ha: "An manta lambar sirri" }, match: /\b(oublie|bloque|bloquee|reinitialiser|manta|rufe|kulle)\b/, declared: { fr: "Déclare un code Airtel Money oublié ou bloqué (code non communiqué)", ha: "An manta lambar sirri ko an kulle ta (ba a faɗi lambar ba)" } },
        ],
      },
      yesNo("fraud_harm",
        { fr: "Avez-vous donné un code ou envoyé de l'argent à cette personne ?", ha: "Kun ba da wata lamba ko kun aika wa mutumin kuɗi?" },
        { fr: "Dit avoir donné un code ou envoyé de l'argent", ha: "Ya ba da lamba ko ya aika kuɗi" },
        { fr: "Dit n'avoir donné aucun code ni envoyé d'argent", ha: "Bai ba da lamba ba, bai aika kuɗi ba" },
        { fr: "Ne sait pas s'il a donné un code", ha: "Bai sani ba ko ya ba da lamba" },
        { when: (s) => s.money_issue === "fraud" }),
      {
        id: "money_when",
        when: (s) => s.money_issue !== "locked" && !(s.money_issue === "fraud" && s.fraud_harm === "no"),
        text: { fr: "Quand est-ce arrivé ?", ha: "Yaushe hakan ya faru?" },
        options: [
          { value: "today", label: { fr: "Aujourd'hui", ha: "Yau" }, match: /\b(aujourd'hui|ce matin|tout a l'heure|maintenant|yau|yanzu)\b/, declared: { fr: "Survenu aujourd'hui", ha: "Ya faru yau" } },
          { value: "week", label: { fr: "Cette semaine", ha: "Wannan makon" }, match: /\b(hier|semaine|jours?|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|jiya|mako)\b/, declared: { fr: "Survenu cette semaine", ha: "Ya faru a wannan makon" } },
          { value: "older", label: { fr: "Plus ancien", ha: "Tun da daɗewa" }, match: /\b(mois|longtemps|ancien|an|annee|wata|dadewa)\b/, declared: { fr: "Survenu il y a plus d'une semaine", ha: "Ya faru fiye da mako guda" } },
        ],
      },
    ],
    advise: (s) => {
      if (s.money_issue === "fraud" && s.fraud_harm === "no") return { next: "maybe", doc: "airtel-money-fraude", say: {
        fr: "Vous avez bien fait de ne rien donner. C'est très probablement une arnaque : raccrochez et ne rappelez pas.",
        ha: "Kun yi daidai da ba ku ba da komai ba. Mai yiwuwa damfara ce: ku kashe wayar, kada ku sake kira.",
      } };
      if (s.money_issue === "fraud") return { next: "agent", doc: "airtel-money-fraude", caveat: true, say: {
        fr: "C'est urgent. Changez votre code PIN tout de suite, depuis le menu Airtel Money, si vous y avez encore accès. N'envoyez plus rien à cette personne.",
        ha: "Wannan gaggawa ce. Ku canza lambar sirrinku yanzu daga menu na Airtel Money, idan har kuna iya shiga. Kada ku sake aika wa mutumin komai.",
      } };
      if (s.money_issue === "wrong_number") return { next: "agent", doc: "airtel-money-mauvais-numero", caveat: true, say: s.money_when === "older" ? {
        fr: "L'envoi date de plus d'une semaine. Vous pouvez toujours déposer une réclamation, mais je ne peux rien vous promettre.",
        ha: "An daɗe da aika kuɗin, fiye da mako guda. Kuna iya kai ƙara, amma ba zan iya yi muku alkawari ba.",
      } : {
        fr: "Agissez vite : plus la réclamation est déposée tôt, mieux c'est.",
        ha: "Ku yi sauri: da wuri kuka kai ƙara, shi ya fi.",
      } };
      if (s.money_issue === "pending") return s.money_when === "today"
        ? { next: "maybe", doc: "airtel-money-non-recu", say: {
            fr: "C'est arrivé aujourd'hui : voici quoi vérifier avant de vous déplacer.",
            ha: "Ya faru yau: ga abin da za ku duba kafin ku je ofis.",
          } }
        : { next: "agent", doc: "airtel-money-non-recu", caveat: true, say: {
            fr: "Ce n'est pas d'aujourd'hui : si l'argent n'est toujours pas là, un agent doit retrouver l'opération.",
            ha: "Ba yau ya faru ba: idan har yanzu kuɗin bai iso ba, sai ma'aikaci ya nemo cinikin.",
          } };
      if (s.money_issue === "locked") return { next: "agent", doc: "airtel-money-code-oublie" };
      return { next: "agent", doc: "airtel-money-incident", caveat: true };
    },
    caveat: {
      fr: "Je ne peux ni voir votre compte, ni annuler ou rembourser une opération. Un agent habilité doit vérifier la situation avec vous.",
      ha: "Ba zan iya ganin asusunku ba, kuma ba zan iya soke ciniki ko mayar da kuɗi ba. Dole ne ma'aikaci mai izini ya duba lamarin tare da ku.",
    },
    toVerify: [
      { fr: "Identité du titulaire du compte", ha: "Shaidar mai asusun" },
      { fr: "Existence et statut réel de l'opération", ha: "Ko cinikin ya wanzu da matsayinsa na gaskiya" },
    ],
    agentOnly: [
      { fr: "Consulter le compte et l'historique dans l'outil officiel", ha: "Duba asusu da tarihinsa a kayan aikin hukuma" },
      { fr: "Décider d'une réclamation, d'un blocage ou d'une réinitialisation", ha: "Yanke shawara kan ƙara, kullewa ko sake saita lamba" },
    ],
    recommendedAction: "Vérifier l'identité du titulaire, consulter l'opération dans l'outil officiel, puis ouvrir une réclamation si nécessaire.",
    checklist: [
      ...COMMON_CHECKS,
      { label: "Contrôler l'original de la pièce d'identité du titulaire", required: true, agentOnly: true },
      { label: "Consulter l'opération dans l'outil officiel", required: true, agentOnly: true },
      { label: "Expliquer la suite et le délai annoncé par la procédure", required: true, agentOnly: false },
      { label: "Rappeler de ne jamais partager PIN, OTP ou mot de passe", required: true, agentOnly: false },
    ],
    priority: (s) =>
      s.money_issue === "fraud" && s.fraud_harm !== "no" ? { level: "high", reason: "Le client signale une possible fraude." }
      : s.money_issue === "wrong_number" && s.money_when === "today" ? { level: "high", reason: "Envoi au mauvais numéro déclaré aujourd'hui : une prise en charge rapide est préférable." }
      : s.money_issue === "wrong_number" ? { level: "elevated", reason: "Envoi au mauvais numéro déclaré." } : null,
  },

  bundles_recharge: {
    code: "bundles_recharge",
    ack: { fr: "D'accord, voyons cela ensemble.", ha: "To, bari mu duba tare." },
    questions: [
      {
        id: "bundle_issue",
        text: { fr: "Que souhaitez-vous faire ?", ha: "Me kuke so ku yi?" },
        options: [
          { value: "missing", label: { fr: "Recharge ou forfait non reçu", ha: "Kati ko kunshi bai shigo ba" }, match: /\b(pas recu|rien recu|non recu|pas credite|pas arrive\w*|perdu|bai shigo|ban samu)\b/, declared: { fr: "Déclare une recharge ou un forfait non reçu", ha: "Kati ko kunshi bai shigo ba" } },
          { value: "consumption", label: { fr: "Mon crédit ou mes données partent vite", ha: "Data na ƙarewa da sauri" }, match: /\b(vite|consomm\w*|epuise\w*|finit|finissent|partent|disparai\w*|disparu\w*|tout seul|sauri|karewa)\b/, declared: { fr: "Trouve que son crédit ou ses données s'épuisent trop vite", ha: "Data na ƙarewa da sauri" } },
          { value: "choose", label: { fr: "Choisir un forfait", ha: "Zaɓar kunshi" }, match: /\b(choisir|quel forfait|conseil\w*|prix|tarif\w*|combien|acheter|zaba|farashi|nawa)\b/, declared: { fr: "Souhaite choisir un forfait adapté", ha: "Yana son zaɓar kunshi da ya dace" } },
        ],
      },
      {
        id: "bundle_use",
        when: (s) => s.bundle_issue === "choose",
        text: { fr: "Vous l'utiliserez surtout pour quoi ?", ha: "Me za ku fi amfani da shi?" },
        options: [
          { value: "videos", label: { fr: "Vidéos, TikTok, YouTube", ha: "Bidiyo, TikTok, YouTube" }, match: /\b(videos?|tiktok|youtube|films?|bidiyo)\b/, hint: /\b(videos?|tiktok|youtube|films?|bidiyo)\b/, declared: { fr: "Usage principal : vidéos", ha: "Babban amfani: bidiyo" } },
          { value: "messages", label: { fr: "WhatsApp, messages", ha: "WhatsApp, saƙonni" }, match: /\b(whatsapp|messages?|messenger|sako\w*)\b/, hint: /\b(whatsapp|messenger)\b/, declared: { fr: "Usage principal : messages", ha: "Babban amfani: saƙonni" } },
          { value: "work", label: { fr: "Travail ou études", ha: "Aiki ko karatu" }, match: /\b(travail\w*|etud\w*|ecole|bureau|cours|aiki|karatu)\b/, hint: /\b(travailler|etudes|etudier|cours)\b/, declared: { fr: "Usage principal : travail ou études", ha: "Babban amfani: aiki ko karatu" } },
          { value: "calls", label: { fr: "Appels", ha: "Kira" }, match: /\b(appels?|appeler|kira)\b/, hint: /\b(appeler|appels)\b/, declared: { fr: "Usage principal : appels", ha: "Babban amfani: kira" } },
        ],
      },
    ],
    advise: (s) => {
      if (s.bundle_issue === "missing") return { next: "maybe", doc: "recharge-non-recue" };
      if (s.bundle_issue === "consumption") return { next: "maybe", doc: "donnees-consommation" };
      const use: Record<string, L> = {
        messages: {
          fr: "Pour WhatsApp en texte et en messages vocaux, un petit forfait Internet suffit : ces usages consomment peu. Évitez seulement les appels vidéo et l'envoi de longues vidéos.",
          ha: "Don rubutu da saƙon murya a WhatsApp, ƙaramin kunshin intanet ya isa: suna cin data kaɗan. Ku guji kiran bidiyo da aika dogayen bidiyoyi kawai.",
        },
        videos: {
          fr: "Pour TikTok, YouTube et les vidéos, prenez un gros volume : c'est ce qui consomme le plus. En baissant la qualité des vidéos, votre forfait durera bien plus longtemps.",
          ha: "Don TikTok, YouTube da bidiyo, ku ɗauki babban kunshi: su ne suka fi cin data. Idan kuka rage ingancin bidiyo, kunshin zai daɗe sosai.",
        },
        work: {
          fr: "Pour travailler ou étudier, un volume moyen, valable plusieurs semaines, convient bien. Les documents et les e-mails consomment peu. Ce sont les visioconférences qui pèsent.",
          ha: "Don aiki ko karatu, matsakaicin kunshi mai tsawon makonni ya dace. Takardu da imel suna cin data kaɗan. Taron bidiyo ne ke cin da yawa.",
        },
        calls: {
          fr: "Si vous appelez surtout, regardez les forfaits d'appels plutôt que les forfaits Internet. Ajoutez des données seulement si vous en avez besoin.",
          ha: "Idan kira kuka fi yi, ku duba kunshin kira maimakon na intanet. Ku ƙara data idan kuna buƙata kawai.",
        },
      };
      const say = use[s.bundle_use ?? ""];
      return say ? { next: "maybe", say, doc: "forfaits-tarifs" } : { next: "maybe", doc: "choisir-forfait" };
    },
    toVerify: [{ fr: "Historique réel des recharges et forfaits de la ligne", ha: "Tarihin gaskiya na kati da kunshi a layin" }],
    agentOnly: [{ fr: "Consulter le solde et l'historique, décider d'une régularisation", ha: "Duba ragowa da tarihi, yanke shawara kan gyara" }],
    recommendedAction: "Consulter l'historique de la ligne avec le client, puis expliquer ou corriger selon la procédure.",
    checklist: [
      ...COMMON_CHECKS,
      { label: "Consulter l'historique de la ligne dans l'outil officiel", required: true, agentOnly: true },
      { label: "Expliquer au client le résultat constaté", required: true, agentOnly: false },
    ],
  },

  esim: {
    code: "esim",
    ack: { fr: "Je vous accompagne pas à pas pour l'eSIM.", ha: "Zan jagorance ku mataki-mataki kan eSIM." },
    questions: [
      yesNo("esim_compatible",
        { fr: "Savez-vous si votre téléphone est compatible eSIM ?", ha: "Kun san ko wayarku tana karɓar eSIM?" },
        { fr: "Dit que son téléphone est compatible eSIM", ha: "Ya ce wayarsa tana karɓar eSIM" },
        { fr: "Dit que son téléphone n'est pas compatible eSIM", ha: "Ya ce wayarsa ba ta karɓar eSIM" },
        { fr: "Ne sait pas si son téléphone est compatible eSIM", ha: "Bai san ko wayarsa tana karɓar eSIM ba" },
        { hintNo: /\b(accepte|compatible|supporte|prend) pas\b|\b(pas compatible|incompatible)\b/ }),
    ],
    advise: (s) => s.esim_compatible === "no"
      ? { next: "maybe", say: {
          fr: "Sans téléphone compatible, l'eSIM n'est pas possible, et aucun réglage n'y changera rien. Gardez votre carte SIM classique : elle vous donne les mêmes services. Vous pourrez passer à l'eSIM le jour où vous changerez de téléphone.",
          ha: "Idan wayar ba ta karɓar eSIM, ba zai yiwu ba, kuma babu saitin da zai canza haka. Ku ci gaba da katin SIM na yau da kullum: hidimomi iri ɗaya ne. Za ku iya komawa eSIM ranar da kuka canza waya.",
        } }
      : { next: "agent", say: GUIDE_DONE },
    guideSlug: "esim-installation",
    guideSteps: (s) => (s.esim_compatible === "no" ? null : s.esim_compatible === "yes" ? [1, 2, 3] : [0, 1, 2, 3]),
    toVerify: [
      { fr: "Compatibilité réelle du téléphone", ha: "Ko wayar tana karɓar eSIM a zahiri" },
      { fr: "Disponibilité du service eSIM pour cette ligne", ha: "Ko akwai hidimar eSIM ga wannan layin" },
    ],
    agentOnly: [{ fr: "Vérifier l'identité puis délivrer ou réémettre un profil eSIM", ha: "Tabbatar da shaida sannan a ba da ko sake ba da eSIM" }],
    recommendedAction: "Vérifier la compatibilité du téléphone, puis accompagner l'activation si le service est disponible.",
    checklist: [
      ...COMMON_CHECKS,
      { label: "Vérifier la compatibilité eSIM du téléphone", required: true, agentOnly: false },
      { label: "Contrôler l'original de la pièce d'identité", required: true, agentOnly: true },
      { label: "Délivrer le profil eSIM dans l'outil officiel", required: true, agentOnly: true },
      { label: "Tester un appel et une connexion avec le client", required: true, agentOnly: false },
    ],
  },

  connectivity: {
    code: "connectivity",
    ack: { fr: "Voyons ce que l'on peut vérifier tout de suite, étape par étape.", ha: "Bari mu duba abin da za a iya yanzu, mataki-mataki." },
    questions: [
      {
        id: "symptom",
        text: { fr: "Que se passe-t-il exactement ?", ha: "Me ke faruwa daidai?" },
        options: [
          { value: "no_signal", label: { fr: "Pas de réseau du tout", ha: "Babu hanyar sadarwa gaba ɗaya" }, match: /\b(pas de reseau|aucun reseau|aucune barre|pas de signal|pas de service|aucun service|hors service|capte (pas|plus)|babu network|ba ta da network|babu sadarwa|babu hanyar)\b/, declared: { fr: "Aucun réseau sur le téléphone", ha: "Babu hanyar sadarwa a waya" } },
          { value: "slow", label: { fr: "Internet très lent", ha: "Intanet a hankali" }, match: /\b(lent|lente|rame|ralenti|hankali|jinkiri)\b/, declared: { fr: "Connexion Internet très lente", ha: "Intanet na tafiya a hankali" } },
          { value: "no_data", label: { fr: "Pas d'Internet", ha: "Babu intanet" }, match: /\b(internet|connexion|data|donnees|4g|3g|whatsapp|intanet)\b/, declared: { fr: "Pas d'accès à Internet", ha: "Babu intanet" } },
          { value: "calls", label: { fr: "Problème d'appels", ha: "Matsalar kira" }, match: /\b(appels?|appeler|kira)\b/, declared: { fr: "Difficultés pour appeler ou recevoir des appels", ha: "Matsalar yin kira ko karɓa" } },
        ],
      },
    ],
    advise: (s) => s.symptom === "slow"
      ? { next: "maybe", say: {
          fr: "Si c'est toujours lent après cela, la cause est souvent l'endroit ou l'affluence. Essayez dehors ou près d'une fenêtre, puis tôt le matin. Si c'est rapide ailleurs, votre téléphone et votre carte ne sont sans doute pas en cause.",
          ha: "Idan har yanzu a hankali ne, yawanci wurin ne ko yawan mutane. Ku gwada a waje ko kusa da taga, sannan da sassafe. Idan yana da sauri a wani wuri, mai yiwuwa ba wayarku ko katinku ba ne matsalar.",
        } }
      : { next: "agent", say: GUIDE_DONE },
    guideSlug: "connectivite-depannage",
    guideSteps: (s) => (s.symptom === "slow" ? [0, 1] : s.symptom === "no_data" ? [1, 0, 2, 3] : s.symptom === "calls" || s.symptom === "no_signal" ? [0, 2, 3] : [0, 1, 2, 3]),
    toVerify: [
      { fr: "État de la couverture à l'endroit concerné", ha: "Yanayin sadarwa a wurin da abin ya shafa" },
      { fr: "État de la carte SIM et du téléphone", ha: "Yanayin katin SIM da wayar" },
    ],
    agentOnly: [{ fr: "Consulter l'état de la ligne et du réseau dans l'outil officiel", ha: "Duba matsayin layi da sadarwa a kayan aikin hukuma" }],
    recommendedAction: "Reprendre après les étapes déjà faites : tester la carte SIM dans un autre téléphone, puis vérifier l'état de la ligne.",
    checklist: [
      ...COMMON_CHECKS,
      { label: "Tester la carte SIM dans un autre téléphone", required: true, agentOnly: false },
      { label: "Vérifier l'état de la ligne dans l'outil officiel", required: true, agentOnly: true },
      { label: "Remplacer la carte SIM ou signaler un incident réseau si nécessaire", required: false, agentOnly: true },
    ],
    priority: (s) => (s.symptom === "no_signal" ? { level: "elevated", reason: "Le client déclare n'avoir aucun réseau." } : null),
  },

  products_info: {
    code: "products_info",
    ack: { fr: "", ha: "" },
    questions: [],
    advise: () => ({ next: "agent" }),
    toVerify: [{ fr: "Conditions en vigueur du produit demandé", ha: "Sharuɗɗan da ke aiki na hidimar da ake nema" }],
    agentOnly: [{ fr: "Confirmer tarifs, conditions et éligibilité", ha: "Tabbatar da farashi, sharuɗɗa da cancanta" }],
    recommendedAction: "Présenter le produit avec les conditions en vigueur.",
    checklist: [
      ...COMMON_CHECKS,
      { label: "Présenter le produit avec les conditions en vigueur", required: true, agentOnly: false },
    ],
  },

  other: {
    code: "other",
    ack: {
      fr: "D'accord. Expliquez-moi en une phrase ce qui vous arrive. Si je ne peux pas le régler, je vous oriente vers un agent.",
      ha: "To. Ku bayyana mini abin da ke faruwa a jimla ɗaya. Idan ba zan iya warware shi ba, zan tura ku wurin ma'aikaci.",
    },
    questions: [],
    advise: () => ({ next: "agent" }),
    toVerify: [{ fr: "Nature exacte de la demande", ha: "Haƙiƙanin buƙatar" }],
    agentOnly: [{ fr: "Orienter vers le service compétent", ha: "Tura zuwa sashen da ya dace" }],
    recommendedAction: "Préciser le besoin avec le client et l'orienter vers le service compétent.",
    checklist: [
      ...COMMON_CHECKS,
      { label: "Préciser le besoin et orienter vers le service compétent", required: true, agentOnly: false },
    ],
  },
};

/** Questions utiles dans ce cas précis : les autres ne sont ni posées ni transmises. */
export const relevantQuestions = (d: Domain, s: Slots) => d.questions.filter((q) => !q.when || q.when(s));
