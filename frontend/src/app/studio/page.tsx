"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { MediaVisual } from "@/components/MediaVisual";
import { PipelineModelMark } from "@/components/PipelineModelMark";
import { StudioHomeComposer } from "@/components/StudioHomeComposer";
import { api } from "@/lib/api";
import { DEFAULT_PIPELINE, pipelineModel } from "@/lib/pipeline-models";
import { visiblePrompt } from "@/lib/themes";
import type { Project } from "@/lib/types";
import { workspaceProjectHref } from "@/components/workspace/workspaceNav";

const LAUNCHED_CARDS = [
  { key: "series", href: "/studio/series", image: "/categories/series.jpg" },
  { key: "video", href: "/studio/video", image: "/categories/video.jpg" },
  { key: "characters", href: "/studio/characters", image: "/categories/characters.jpg" },
  { key: "edit", href: "/studio/edit", image: "/categories/edit.jpg" },
] as const;

const SECTION_TITLE = "zy-home-ink text-[20px] leading-7 font-semibold tracking-[-0.02em]";

const HOME_COPY = {
  fr: {
    heroBefore: "Que voulez-vous",
    heroAfter: "créer aujourd’hui ?",
    modelsLink: "Modèles",
    charactersLink: "Personnages",
    poweredBy: "Générer avec",
    launchedTitle: "Nouveautés",
    launched: {
      series: "Lancer une série",
      video: "Créer une vidéo",
      characters: "Créer un personnage",
      edit: "Monter un film",
    },
    nextTitle: "Pour votre prochaine création",
    ideas: [
      {
        label: "Film court",
        prompt: "Écris un film court de 30 secondes sur une rencontre inattendue dans un train de nuit.",
      },
      {
        label: "Pub produit",
        prompt: "Crée une pub produit de 20 secondes pour un casque audio minimaliste.",
      },
      {
        label: "Clip social",
        prompt: "Crée un clip social vertical de 15 secondes pour le lancement d’une marque de thé.",
      },
      {
        label: "Micro-drama",
        prompt: "Écris un micro-drama en trois épisodes : deux voisins découvrent un secret commun.",
      },
      {
        label: "Explicatif",
        prompt: "Explique comment fonctionne un panneau solaire en 30 secondes.",
      },
    ],
    recentProjects: "Projets récents",
    allProjects: "Tous les projets",
    newProject: "Nouveau projet",
    emptyProjects: "Aucun projet pour le moment.",
    projectsError: "Impossible de charger vos projets.",
    retry: "Réessayer",
  },
  en: {
    heroBefore: "What will you",
    heroAfter: "create today?",
    modelsLink: "Models",
    charactersLink: "Characters",
    poweredBy: "Generate with",
    launchedTitle: "Just launched",
    launched: {
      series: "Start a series",
      video: "Make a video",
      characters: "Create a character",
      edit: "Edit a film",
    },
    nextTitle: "For your next generation",
    ideas: [
      {
        label: "Short film",
        prompt: "Write a 30-second short film about an unexpected encounter on a night train.",
      },
      {
        label: "Product ad",
        prompt: "Create a 20-second product ad for minimalist over-ear headphones.",
      },
      {
        label: "Social clip",
        prompt: "Create a 15-second vertical social clip for a tea brand launch.",
      },
      {
        label: "Micro-drama",
        prompt: "Write a three-episode micro-drama: two neighbours discover a shared secret.",
      },
      {
        label: "Explainer",
        prompt: "Explain how a solar panel works in 30 seconds.",
      },
    ],
    recentProjects: "Recent projects",
    allProjects: "All projects",
    newProject: "New project",
    emptyProjects: "No projects yet.",
    projectsError: "Couldn’t load your projects.",
    retry: "Retry",
  },
} as const;

export default function StudioPage() {
  const { locale } = useLanguage();
  const isEn = locale === "en";
  const copy = HOME_COPY[isEn ? "en" : "fr"];

  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsStatus, setProjectsStatus] = useState<"loading" | "ready" | "error">("loading");
  const [idea, setIdea] = useState<{ text: string; nonce: number } | null>(null);

  const loadProjects = useCallback(() => {
    setProjectsStatus("loading");
    api<Project[]>("/v1/projects")
      .then((list) => {
        setProjects(Array.isArray(list) ? list : []);
        setProjectsStatus("ready");
      })
      .catch(() => setProjectsStatus("error"));
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const featuredModels = [
    pipelineModel("video", DEFAULT_PIPELINE.video),
    pipelineModel("image", DEFAULT_PIPELINE.image),
    pipelineModel("llm", DEFAULT_PIPELINE.llm),
  ];

  return (
    <div className="zy-home relative min-h-full overflow-hidden">
      <div
        aria-hidden="true"
        className="zy-home-aura pointer-events-none absolute inset-x-0 top-0 h-[620px]"
      />

      <div className="relative mx-auto w-full max-w-[1160px] px-4 pt-6 pb-16 sm:px-6">
        <section className="mx-auto flex w-full flex-col items-center pt-10 sm:pt-[72px]">
          <h1 className="zy-home-ink flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-[24px] leading-[1.25] font-normal tracking-[-0.01em] sm:gap-x-2.5 sm:text-[36px] sm:leading-[40px]">
            <span>{copy.heroBefore}</span>
            <span className="zy-home-hero-tile relative inline-flex h-[41px] w-[62px] shrink-0 items-center justify-center overflow-hidden rounded-[10px] align-middle">
              <Image
                src="/categories/video.jpg"
                alt=""
                fill
                sizes="62px"
                className="object-cover"
              />
            </span>
            <span>{copy.heroAfter}</span>
          </h1>

          <StudioHomeComposer
            projects={projects}
            projectsStatus={projectsStatus}
            onRetryProjects={loadProjects}
            idea={idea}
          />

          <div className="mt-3 flex w-full max-w-[840px] flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="-ml-2 flex items-center gap-0.5">
              <Link
                href="/studio/video"
                className="zy-home-link zy-home-focus inline-flex h-8 items-center rounded-full px-2 text-[13px] font-medium"
              >
                {copy.modelsLink}
              </Link>
              <Link
                href="/studio/characters"
                className="zy-home-link zy-home-focus inline-flex h-8 items-center rounded-full px-2 text-[13px] font-medium"
              >
                {copy.charactersLink}
              </Link>
              <Link
                href="/studio/edit?blank=1"
                className="zy-home-link zy-home-focus inline-flex h-8 items-center rounded-full px-2 text-[13px] font-medium"
              >
                {isEn ? "Timeline Editor" : "Éditeur timeline"}
              </Link>
            </div>
            <Link
              href="/studio/video"
              className="zy-home-generate zy-home-focus inline-flex h-8 items-center gap-2 rounded-full pr-1.5 pl-3 text-[13px] font-medium"
            >
              {copy.poweredBy}
              <span className="flex items-center -space-x-1">
                {featuredModels.map((model) => (
                  <PipelineModelMark
                    key={model.id}
                    model={model}
                    className="zy-home-model-ring size-5 rounded-md"
                  />
                ))}
              </span>
            </Link>
          </div>
        </section>

        <section className="mt-[52px]" aria-labelledby="home-launched-title">
          <h2 id="home-launched-title" className={SECTION_TITLE}>
            {copy.launchedTitle}
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-x-2 gap-y-5 sm:grid-cols-4 sm:gap-2">
            {LAUNCHED_CARDS.map((card) => (
              <Link
                key={card.key}
                href={card.href}
                className="group zy-home-focus block rounded-2xl"
              >
                <div className="zy-home-media relative aspect-[272/160] overflow-hidden rounded-[22px]">
                  <Image
                    src={card.image}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 50vw, 272px"
                    className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.025]"
                  />
                </div>
                <p className="zy-home-card-title mt-2.5 px-0.5 text-[13px] leading-5 font-medium sm:text-sm">
                  {copy.launched[card.key]}
                </p>
              </Link>
            ))}
          </div>
        </section>

        <section className="mt-10 sm:mt-12" aria-labelledby="home-next-title">
          <h2 id="home-next-title" className={SECTION_TITLE}>
            {copy.nextTitle}
          </h2>
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:pb-0 lg:grid-cols-5 [&::-webkit-scrollbar]:hidden">
            {copy.ideas.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => setIdea({ text: item.prompt, nonce: Date.now() })}
                data-active={idea?.text === item.prompt ? "true" : undefined}
                className="zy-home-idea zy-home-focus flex min-h-[88px] min-w-[160px] shrink-0 items-end rounded-2xl px-4 py-3 text-left text-[13px] leading-5 font-medium sm:min-w-0"
              >
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </div>
        </section>

        {projectsStatus === "ready" ? (
          <section className="mt-10 sm:mt-12" aria-labelledby="home-projects-title">
            <div className="flex items-center justify-between gap-3">
              <h2 id="home-projects-title" className={SECTION_TITLE}>
                {copy.recentProjects}
              </h2>
              <Link href="/studio/projects" className="zy-home-link zy-home-focus text-[13px] font-medium">
                {copy.allProjects}
              </Link>
            </div>
            {projects.length > 0 ? (
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {projects.slice(0, 6).map((project, index) => (
                  <Link
                    key={project.id}
                    href={workspaceProjectHref(project.id)}
                    className="group zy-home-panel zy-home-focus block overflow-hidden rounded-2xl"
                  >
                    <MediaVisual title={project.format} index={index} className="aspect-[16/9]" />
                    <div className="p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="zy-home-ink truncate text-sm leading-5 font-medium">{project.title}</h3>
                        <span className="zy-home-status shrink-0 rounded-full px-2 py-0.5 text-xs leading-4 font-medium">
                          {project.status}
                        </span>
                      </div>
                      <p className="zy-home-muted mt-2 line-clamp-2 text-[13px] leading-5">
                        {visiblePrompt(project.prompt)}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="zy-project-empty mt-4">
                <p>{copy.emptyProjects}</p>
                <Link href="/studio/projects" className="zy-home-focus">
                  {copy.newProject}
                </Link>
              </div>
            )}
          </section>
        ) : projectsStatus === "error" ? (
          <section className="mt-10 sm:mt-12">
            <p className="zy-home-muted flex flex-wrap items-center gap-2 text-[13px]">
              {copy.projectsError}
              <button
                type="button"
                onClick={loadProjects}
                className="zy-home-spark zy-home-focus inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium transition-colors duration-150 ease-out hover:bg-[var(--home-surface-soft)]"
              >
                <RefreshCw size={12} />
                {copy.retry}
              </button>
            </p>
          </section>
        ) : null}
      </div>
    </div>
  );
}
