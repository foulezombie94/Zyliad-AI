"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { MediaVisual } from "@/components/MediaVisual";
import { StudioGlyph } from "@/components/StudioGlyph";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api";
import { categoryRole, categoryTitle, mainCategories } from "@/lib/categories";
import { categoryIconList, categoryTones, type CategorySlug } from "@/lib/studio-icons";
import { visiblePrompt } from "@/lib/themes";
import type { MeResponse, Project } from "@/lib/types";

export default function StudioPage() {
  const { locale, t } = useLanguage();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api<MeResponse>("/v1/me"), api<Project[]>("/v1/projects")])
      .then(([profile, list]) => {
        setMe(profile);
        setProjects(list);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <div className="px-4 py-6 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[#828282]">
            {t.studioHomeEyebrow}
          </p>
          <h1 className="hf-display mt-1 text-3xl uppercase tracking-tight text-white md:text-4xl">
            {t.studioHomeTitle}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#828282]">
            {me?.display_name ? `${me.display_name}. ` : ""}
            {t.studioHomeBody}
          </p>
        </div>
        <Button asChild variant="brand" className="h-11 rounded-xl px-4">
          <Link href="/studio/production">{t.generate}</Link>
        </Button>
      </div>

      <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {mainCategories.map((category, index) => {
          const Icon = categoryIconList[index] ?? Sparkles;
          return (
            <Link key={category.slug} href={category.href}>
              <Card className="h-full overflow-hidden rounded-2xl border-0 bg-[#1c1e21] py-0 ring-white/[0.06] transition-colors hover:ring-white/20">
                <div className="relative aspect-[16/9]">
                  <Image
                    src={category.image}
                    alt=""
                    fill
                    quality={85}
                    preload={index === 0}
                    className="object-cover"
                    sizes="(max-width: 768px) 100vw, 33vw"
                  />
                </div>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <StudioGlyph
                      icon={Icon}
                      tone={categoryTones[category.slug as CategorySlug]}
                      size="lg"
                    />
                    <Badge variant="outline" className="border-white/10 text-[#828282]">
                      {String(index + 1).padStart(2, "0")}
                    </Badge>
                  </div>
                  <CardTitle className="text-white">{categoryTitle(category, locale)}</CardTitle>
                  <CardDescription>{categoryRole(category, locale)}</CardDescription>
                </CardHeader>
              </Card>
            </Link>
          );
        })}
      </div>

      {error && (
        <p className="mt-6 rounded-2xl border border-[#fa0019]/40 bg-[#fa0019]/10 p-4 text-sm">
          {error}
        </p>
      )}

      <div className="mt-10">
        <h2 className="hf-display text-xl uppercase text-white">{t.recentProjects}</h2>
        {projects.length === 0 ? (
          <Card className="mt-4 rounded-2xl border-0 bg-[#1c1e21] py-10 text-center ring-white/[0.06]">
            <CardContent>
              <p className="text-sm text-[#828282]">{t.noFilms}</p>
              <Button asChild variant="brand" className="mt-4 h-10 rounded-xl">
                <Link href="/studio/production">{t.startProduction}</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((project, index) => (
              <Link key={project.id} href={`/studio/projects/${project.id}`}>
                <Card className="overflow-hidden rounded-2xl border-0 bg-[#1c1e21] py-0 ring-white/[0.06] hover:ring-white/20">
                  <MediaVisual
                    title={project.format}
                    index={index}
                    className="aspect-[16/9]"
                  />
                  <CardContent className="p-4">
                    <div className="flex justify-between font-mono text-[11px] uppercase tracking-wider text-[#828282]">
                      <span>{project.format}</span>
                      <span>{project.status}</span>
                    </div>
                    <h3 className="mt-2 font-semibold text-white">{project.title}</h3>
                    <p className="mt-1 line-clamp-2 text-sm text-[#828282]">{visiblePrompt(project.prompt)}</p>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
