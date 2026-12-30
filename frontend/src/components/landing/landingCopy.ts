import type { Locale } from "@/lib/i18n";

export type LandingIconName =
  | "video"
  | "series"
  | "production"
  | "edit"
  | "characters"
  | "content"
  | "star"
  | "z"
  | "film"
  | "menu"
  | "close";

export type LandingCopy = {
  navLabel: string;
  menu: string;
  closeMenu: string;
  login: string;
  signup: string;
  openStudio: string;
  language: string;
  heroTitle: string;
  heroTitleAccent: string;
  heroLead: string;
  heroLeadStrong: string;
  heroPrimary: string;
  heroSecondary: string;
  heroPromptLabel: string;
  heroPromptPlaceholder: string;
  heroPromptBrief: string;
  heroSubmit: string;
  heroLogin: string;
  heroShotMainAlt: string;
  heroShotSeriesAlt: string;
  modulesTitle: string;
  modulesLead: string;
  productsTitle: string;
  productsLead: string;
  discover: string;
  workflowTitle: string;
  workflowLead: string;
  studioTitle: string;
  studioLead: string;
  faqTitle: string;
  faqLead: string;
  faq: { q: string; a: string }[];
  ctaTitle: string;
  ctaLead: string;
  ctaPrimary: string;
  ctaSecondary: string;
  footerProduct: string;
  footerAccount: string;
  footerLegal: string;
  footerAbout: string;
  footerPrivacy: string;
  footerTerms: string;
  footerContact: string;
  footerRights: string;
  modules: { id: string; icon: LandingIconName; title: string; body: string }[];
  products: {
    id: string;
    icon: LandingIconName;
    title: string;
    body: string;
    tags: string[];
    tone: "blue" | "lime" | "ink" | "sky" | "sand";
  }[];
  workflow: { icon: LandingIconName; title: string; body: string }[];
  studioModes: { title: string; body: string }[];
};

const fr: LandingCopy = {
  navLabel: "Navigation principale",
  menu: "Menu",
  closeMenu: "Fermer le menu",
  login: "Connexion",
  signup: "Créer un compte",
  openStudio: "Ouvrir le studio",
  language: "Langue",
  heroTitle: "Créez des vidéos IA",
  heroTitleAccent: "pour TikTok, Reels et Shorts",
  heroLead:
    "Zyliad est un studio de création vidéo IA qui transforme une idée ou un prompt en vidéo complète : scénario, personnages, scènes, montage et sous-titres, réunis au même endroit.",
  heroLeadStrong: "",
  heroPrimary: "Essayer maintenant",
  heroSecondary: "Découvrir les outils",
  heroPromptLabel: "Brief du film",
  heroPromptPlaceholder: "Décrivez le plan, le décor et les personnages.",
  heroPromptBrief:
    "Travelling cinéma dans les rues de Tokyo sous la pluie, néons dans les flaques, deux personnages qui se retrouvent sous un porche.",
  heroSubmit: "Commencer le film",
  heroLogin: "Déjà un compte ? Connexion",
  heroShotMainAlt:
    "Éditeur Zyliad avec un plan de Tokyo sous la pluie et la timeline du film.",
  heroShotSeriesAlt:
    "Séries Zyliad avec des stills de personnages cohérents d'un épisode à l'autre.",
  modulesTitle: "Tout le studio, dans une seule interface.",
  modulesLead:
    "Six modules pour écrire, générer, caster, monter et publier sans changer d'outil.",
  productsTitle: "Chaque étape a son atelier.",
  productsLead:
    "Passez d'une idée à une vidéo prête à diffuser, module après module.",
  discover: "Voir le module",
  workflowTitle: "Quatre temps pour produire un film.",
  workflowLead:
    "Le studio suit le même rythme qu'une petite équipe de production.",
  studioTitle: "Trois façons de travailler dans Zyliad.",
  studioLead:
    "Un clip isolé, une série en épisodes, ou un lot de contenus pour les réseaux.",
  faqTitle: "Questions sur Zyliad",
  faqLead:
    "Réponses courtes sur le studio, les formats et les crédits d’inscription.",
  faq: [
    {
      q: "Qu’est-ce que Zyliad ?",
      a: "Zyliad est un studio de création vidéo IA qui transforme une idée ou un prompt en vidéo complète : scénario, personnages, scènes, montage et sous-titres, réunis au même endroit.",
    },
    {
      q: "Puis-je créer des vidéos TikTok, Reels et Shorts ?",
      a: "Oui. Vous partez d’un prompt, générez les plans, montez, ajoutez les sous-titres, puis exportez en 9:16. La publication sur TikTok, Reels ou Shorts se fait ensuite hors de Zyliad.",
    },
    {
      q: "Que comprend l’inscription ?",
      a: "120 crédits sont offerts à l’inscription. Une génération de projet ou d’épisode réserve 24 crédits.",
    },
    {
      q: "Les personnages restent-ils les mêmes d’un plan à l’autre ?",
      a: "Oui. Les outils personnages gardent visages, tenues et attitudes reconnaissables, y compris d’un épisode de série au suivant.",
    },
    {
      q: "Quels formats d’export sont disponibles ?",
      a: "9:16, 16:9, 1:1 et 4:5, selon l’endroit où la vidéo sera vue.",
    },
    {
      q: "L’interface existe-t-elle en français et en anglais ?",
      a: "Oui. La page d’accueil et le studio peuvent passer du français à l’anglais.",
    },
  ],
  ctaTitle: "Ouvrez le studio et lancez votre premier film.",
  ctaLead:
    "120 crédits offerts à l'inscription pour vos premières productions.",
  ctaPrimary: "Créer un compte",
  ctaSecondary: "Connexion",
  footerProduct: "Produit",
  footerAccount: "Compte",
  footerLegal: "Informations",
  footerAbout: "À propos",
  footerPrivacy: "Confidentialité",
  footerTerms: "Conditions",
  footerContact: "Contact",
  footerRights: "Zyliad AI",
  modules: [
    {
      id: "video",
      icon: "video",
      title: "Création vidéo",
      body: "Texte vers vidéo, avec plusieurs modèles.",
    },
    {
      id: "series",
      icon: "series",
      title: "Séries",
      body: "Une histoire, des épisodes, un casting.",
    },
    {
      id: "production",
      icon: "production",
      title: "Production",
      body: "Scénario, storyboard, plans et export.",
    },
    {
      id: "edit",
      icon: "edit",
      title: "Éditeur",
      body: "Montage, voix, musique et sous-titres.",
    },
    {
      id: "characters",
      icon: "characters",
      title: "Personnages",
      body: "Un casting reconnaissable d'un plan à l'autre.",
    },
    {
      id: "content",
      icon: "content",
      title: "Contenu",
      body: "Shorts, YouTube et formats carrés.",
    },
  ],
  products: [
    {
      id: "video",
      icon: "video",
      title: "Création vidéo",
      body: "Décrivez le plan. Zyliad génère la séquence avec le modèle qui convient au mouvement, au cadre et à la durée.",
      tags: ["Texte vers vidéo", "Multi-modèles", "9:16 et 16:9"],
      tone: "blue",
    },
    {
      id: "series",
      icon: "series",
      title: "Séries",
      body: "Posez l'univers, les personnages et le fil des épisodes. Chaque nouvel épisode reprend le même casting.",
      tags: ["Épisodes", "Univers", "Continuité"],
      tone: "lime",
    },
    {
      id: "edit",
      icon: "edit",
      title: "Éditeur vidéo",
      body: "Assemblez les plans sur une timeline, puis ajoutez la voix, la musique et les sous-titres avant l'export.",
      tags: ["Timeline", "Audio", "Sous-titres"],
      tone: "ink",
    },
    {
      id: "characters",
      icon: "characters",
      title: "Personnages",
      body: "Créez des visages, des tenues et des attitudes stables. Le casting reste le même d'une scène à l'autre.",
      tags: ["Casting", "Cohérence", "Bibliothèque"],
      tone: "sky",
    },
    {
      id: "content",
      icon: "content",
      title: "Bibliothèque de contenu",
      body: "Préparez les formats des réseaux : vertical pour les Shorts, large pour YouTube, carré pour le fil.",
      tags: ["Shorts", "YouTube", "Formats"],
      tone: "sand",
    },
    {
      id: "production",
      icon: "production",
      title: "Production Studio",
      body: "Partez d'une idée, obtenez le scénario, le découpage, les plans, puis le fichier final.",
      tags: ["Scénario", "Storyboard", "Export"],
      tone: "blue",
    },
  ],
  workflow: [
    {
      icon: "film",
      title: "Écrire l'idée",
      body: "Un prompt, un brief ou le début d'une série suffisent pour lancer la production.",
    },
    {
      icon: "characters",
      title: "Fixer le casting",
      body: "Les personnages restent reconnaissables, même quand le décor ou le format change.",
    },
    {
      icon: "edit",
      title: "Monter le film",
      body: "Les plans se placent sur la timeline avec la voix, la musique et le texte à l'écran.",
    },
    {
      icon: "content",
      title: "Publier le format",
      body: "Exportez en 9:16, 16:9, 1:1 ou 4:5, selon l'endroit où la vidéo sera vue.",
    },
  ],
  studioModes: [
    {
      title: "Un clip isolé",
      body: "Générez une vidéo courte à partir d'un prompt, puis montez-la dans l'éditeur.",
    },
    {
      title: "Une série complète",
      body: "Gardez le même univers et le même casting d'un épisode au suivant.",
    },
    {
      title: "Un lot de contenus",
      body: "Déclinez une idée en plusieurs formats pour les réseaux, depuis la bibliothèque.",
    },
  ],
};

const en: LandingCopy = {
  navLabel: "Primary navigation",
  menu: "Menu",
  closeMenu: "Close menu",
  login: "Sign in",
  signup: "Create an account",
  openStudio: "Open the studio",
  language: "Language",
  heroTitle: "AI Video Generator",
  heroTitleAccent: "for TikTok, Reels & Shorts",
  heroLead:
    "Zyliad is an all-in-one AI video studio that turns text prompts into ready-to-publish short-form videos in minutes. Create scripts, AI images, characters, scenes and subtitles — all in one place.",
  heroLeadStrong: "",
  heroPrimary: "Try it now",
  heroSecondary: "Explore the tools",
  heroPromptLabel: "Film brief",
  heroPromptPlaceholder: "Describe the shot, the setting, and the characters.",
  heroPromptBrief:
    "Cinematic tracking shot through rainy Tokyo streets, neon in the puddles, two characters meeting under a porch.",
  heroSubmit: "Start the film",
  heroLogin: "Already have an account? Log in",
  heroShotMainAlt:
    "Zyliad editor showing a finished Tokyo rain shot and the film timeline.",
  heroShotSeriesAlt:
    "Zyliad series with character-consistent stills across episodes.",
  modulesTitle: "The whole studio, in one interface.",
  modulesLead:
    "Six modules to write, generate, cast, edit, and publish without switching tools.",
  productsTitle: "Each step has its own workshop.",
  productsLead: "Move from an idea to a video ready to share, module by module.",
  discover: "See the module",
  workflowTitle: "Four beats to produce a film.",
  workflowLead: "The studio follows the same rhythm as a small production team.",
  studioTitle: "Three ways to work in Zyliad.",
  studioLead:
    "A single clip, a series of episodes, or a batch of social content.",
  faqTitle: "Questions about Zyliad",
  faqLead:
    "Short answers about the studio, export formats, and signup credits.",
  faq: [
    {
      q: "What is Zyliad?",
      a: "Zyliad is an all-in-one AI video studio that turns text prompts into ready-to-publish short-form videos in minutes: scripts, AI images, characters, scenes, and subtitles in one place.",
    },
    {
      q: "Can I make TikTok, Reels, and Shorts videos?",
      a: "Yes. You start from a prompt, generate shots, edit, add captions, and export in 9:16. Publishing to TikTok, Reels, or Shorts happens outside Zyliad.",
    },
    {
      q: "What do I get when I create an account?",
      a: "120 credits are included at signup. A project or episode generation reserves 24 credits.",
    },
    {
      q: "Do characters stay the same from shot to shot?",
      a: "Yes. Character tools keep faces, outfits, and attitudes recognizable, including from one series episode to the next.",
    },
    {
      q: "Which export formats are available?",
      a: "9:16, 16:9, 1:1, and 4:5, depending on where the video will be seen.",
    },
    {
      q: "Is the interface available in English and French?",
      a: "Yes. The landing page and studio can switch between English and French.",
    },
  ],
  ctaTitle: "Open the studio and start your first film.",
  ctaLead: "120 credits are included at signup for your first productions.",
  ctaPrimary: "Create an account",
  ctaSecondary: "Sign in",
  footerProduct: "Product",
  footerAccount: "Account",
  footerLegal: "Information",
  footerAbout: "About",
  footerPrivacy: "Privacy",
  footerTerms: "Terms",
  footerContact: "Contact",
  footerRights: "Zyliad AI",
  modules: [
    {
      id: "video",
      icon: "video",
      title: "Video creation",
      body: "Text to video, with several models.",
    },
    {
      id: "series",
      icon: "series",
      title: "Series",
      body: "One story, episodes, and a cast.",
    },
    {
      id: "production",
      icon: "production",
      title: "Production",
      body: "Script, storyboard, shots, and export.",
    },
    {
      id: "edit",
      icon: "edit",
      title: "Editor",
      body: "Cuts, voice, music, and subtitles.",
    },
    {
      id: "characters",
      icon: "characters",
      title: "Characters",
      body: "A cast that stays recognizable shot to shot.",
    },
    {
      id: "content",
      icon: "content",
      title: "Content",
      body: "Shorts, YouTube, and square formats.",
    },
  ],
  products: [
    {
      id: "video",
      icon: "video",
      title: "Video creation",
      body: "Describe the shot. Zyliad generates the sequence with the model that fits the motion, frame, and duration.",
      tags: ["Text to video", "Multi-model", "9:16 and 16:9"],
      tone: "blue",
    },
    {
      id: "series",
      icon: "series",
      title: "Series",
      body: "Set the world, the characters, and the episode arc. Each new episode keeps the same cast.",
      tags: ["Episodes", "World", "Continuity"],
      tone: "lime",
    },
    {
      id: "edit",
      icon: "edit",
      title: "Video editor",
      body: "Assemble shots on a timeline, then add voice, music, and subtitles before export.",
      tags: ["Timeline", "Audio", "Subtitles"],
      tone: "ink",
    },
    {
      id: "characters",
      icon: "characters",
      title: "Characters",
      body: "Create stable faces, outfits, and attitudes. The cast stays the same from one scene to the next.",
      tags: ["Cast", "Consistency", "Library"],
      tone: "sky",
    },
    {
      id: "content",
      icon: "content",
      title: "Content library",
      body: "Prepare social formats: vertical for Shorts, wide for YouTube, square for the feed.",
      tags: ["Shorts", "YouTube", "Formats"],
      tone: "sand",
    },
    {
      id: "production",
      icon: "production",
      title: "Production Studio",
      body: "Start from an idea, then get the script, shot list, generated shots, and the final file.",
      tags: ["Script", "Storyboard", "Export"],
      tone: "blue",
    },
  ],
  workflow: [
    {
      icon: "film",
      title: "Write the idea",
      body: "A prompt, a brief, or the start of a series is enough to begin production.",
    },
    {
      icon: "characters",
      title: "Lock the cast",
      body: "Characters stay recognizable even when the set or the format changes.",
    },
    {
      icon: "edit",
      title: "Edit the film",
      body: "Shots land on the timeline with voice, music, and on-screen text.",
    },
    {
      icon: "content",
      title: "Publish the format",
      body: "Export in 9:16, 16:9, 1:1, or 4:5, depending on where the video will be seen.",
    },
  ],
  studioModes: [
    {
      title: "A single clip",
      body: "Generate a short video from a prompt, then edit it in the studio.",
    },
    {
      title: "A full series",
      body: "Keep the same world and the same cast from one episode to the next.",
    },
    {
      title: "A content batch",
      body: "Turn one idea into several social formats from the library.",
    },
  ],
};

export const landingCopy: Record<Locale, LandingCopy> = { fr, en };
