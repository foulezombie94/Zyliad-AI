"use client";

import { useRouter } from "next/navigation";
import {
  Camera,
  Clapperboard,
  PenLine,
  Scissors,
  Users,
  Volume2,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { useWorkspaceProjectId } from "@/components/workspace/WorkspaceProjectContext";

const ROLES = [
  {
    id: "screenwriter",
    icon: PenLine,
    href: "/studio/create",
    fr: {
      title: "Scénariste",
      body: "Écrit le récit, les dialogues et le découpage en scènes.",
      prompt:
        "Tu es le scénariste Zyliad. Écris ou révise le scénario du projet en cours : logline, beats, dialogues et découpage en scènes.",
    },
    en: {
      title: "Screenwriter",
      body: "Writes the story, dialogue, and scene split.",
      prompt:
        "You are the Zyliad screenwriter. Write or revise the current project script: logline, beats, dialogue, and scene split.",
    },
  },
  {
    id: "casting",
    icon: Users,
    href: "/studio/create",
    fr: {
      title: "Casting",
      body: "Définit les personnages, leur look et leur voix.",
      prompt:
        "Tu es le directeur de casting Zyliad. Propose ou affine le casting du projet : identité, apparence, garde-robe et voix de chaque personnage.",
    },
    en: {
      title: "Casting",
      body: "Defines characters, looks, and voices.",
      prompt:
        "You are the Zyliad casting director. Propose or refine the project cast: identity, appearance, wardrobe, and voice for each character.",
    },
  },
  {
    id: "storyboard",
    icon: Clapperboard,
    href: "/studio/create",
    fr: {
      title: "Storyboard",
      body: "Découpe le film en plans lisibles.",
      prompt:
        "Tu es le storyboarder Zyliad. Découpe le projet en plans : action, cadre, durée et continuité d’un plan à l’autre.",
    },
    en: {
      title: "Storyboard",
      body: "Breaks the film into readable shots.",
      prompt:
        "You are the Zyliad storyboard artist. Break the project into shots: action, framing, duration, and continuity from shot to shot.",
    },
  },
  {
    id: "cinematographer",
    icon: Camera,
    href: "/studio/create",
    fr: {
      title: "Chef opérateur",
      body: "Choisit lumière, optique et mouvement de caméra.",
      prompt:
        "Tu es le chef opérateur Zyliad. Définis la lumière, l’optique, le mouvement de caméra et l’atmosphère visuelle du projet.",
    },
    en: {
      title: "Cinematographer",
      body: "Sets light, lens, and camera movement.",
      prompt:
        "You are the Zyliad cinematographer. Define lighting, lensing, camera movement, and the visual atmosphere of the project.",
    },
  },
  {
    id: "editor",
    icon: Scissors,
    href: "/studio/create",
    fr: {
      title: "Monteur",
      body: "Assemble le rythme, les coupes et la continuité.",
      prompt:
        "Tu es le monteur Zyliad. Propose le rythme du montage, l’ordre des plans, les coupes et la continuité du film.",
    },
    en: {
      title: "Editor",
      body: "Shapes rhythm, cuts, and continuity.",
      prompt:
        "You are the Zyliad editor. Propose the cut rhythm, shot order, transitions, and continuity of the film.",
    },
  },
  {
    id: "sound",
    icon: Volume2,
    href: "/studio/create",
    fr: {
      title: "Son",
      body: "Voix, musique, bruitage et mix.",
      prompt:
        "Tu es l’ingénieur du son Zyliad. Définis les voix, la musique, les bruitages et le mix du projet.",
    },
    en: {
      title: "Sound",
      body: "Voice, music, effects, and mix.",
      prompt:
        "You are the Zyliad sound designer. Define voices, music, effects, and the mix for the project.",
    },
  },
] as const;

const COPY = {
  fr: {
    kicker: "Équipe",
    title: "Agents",
    lead: "Choisissez un rôle. Zyliad ouvre la création avec ce métier déjà dans le prompt.",
    open: "Ouvrir",
  },
  en: {
    kicker: "Crew",
    title: "Agents",
    lead: "Pick a role. Zyliad opens create with that job already in the prompt.",
    open: "Open",
  },
} as const;

export function AgentsPanel() {
  const router = useRouter();
  const { locale } = useLanguage();
  const lang = locale === "en" ? "en" : "fr";
  const copy = COPY[lang];
  const projectId = useWorkspaceProjectId();

  function openRole(role: (typeof ROLES)[number]) {
    const prompt = role[lang].prompt;
    const params = new URLSearchParams();
    params.set("prompt", prompt);
    params.set("role", role.id);
    if (projectId) params.set("project", projectId);
    router.push(`${role.href}?${params.toString()}`);
  }

  return (
    <div className="min-h-full bg-[#141414] text-white">
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6 px-5 py-6">
        <header>
          <p className="text-[12px] tracking-[0.08em] text-[#8a8a8a] uppercase">{copy.kicker}</p>
          <h1 className="mt-1 text-[20px] leading-6 font-semibold tracking-[-0.02em]">{copy.title}</h1>
          <p className="mt-2 max-w-[640px] text-[13px] leading-5 text-[#9a9a9a]">{copy.lead}</p>
        </header>

        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {ROLES.map((role) => {
            const Icon = role.icon;
            const meta = role[lang];
            return (
              <li key={role.id}>
                <button
                  type="button"
                  onClick={() => openRole(role)}
                  className="flex h-full w-full flex-col rounded-xl border border-white/[0.06] bg-[#1a1a1a] p-4 text-left hover:border-white/[0.12] hover:bg-[#1e1e1e]"
                >
                  <span className="grid size-8 place-items-center rounded-lg bg-white/[0.06] text-[#d1fe17]">
                    <Icon size={16} />
                  </span>
                  <span className="mt-3 text-[14px] font-medium text-white">{meta.title}</span>
                  <span className="mt-1 flex-1 text-[13px] leading-5 text-[#9a9a9a]">{meta.body}</span>
                  <span className="mt-4 text-[12px] font-medium text-[#d1fe17]">{copy.open}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
