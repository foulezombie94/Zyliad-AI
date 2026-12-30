"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import type { Project } from "@/lib/types";
import {
  workspaceHref,
  type WorkspaceSection,
} from "@/components/workspace/workspaceNav";

export function WorkspaceProjectRedirect({
  section,
}: {
  section?: WorkspaceSection;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const requested = searchParams.get("project");
    const view = searchParams.get("view");
    const generation = searchParams.get("generation");

    api<Project[]>("/v1/projects")
      .then((list) => {
        if (cancelled) return;
        const projects = Array.isArray(list) ? list : [];
        const latest = [...projects].sort(
          (a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at),
        )[0];
        const projectId = requested || latest?.id;
        if (!projectId) {
          router.replace("/studio/projects");
          return;
        }
        router.replace(
          workspaceHref(projectId, section, { view, generation }),
        );
      })
      .catch(() => {
        if (!cancelled) setError("Impossible d’ouvrir le workspace du projet.");
      });

    return () => {
      cancelled = true;
    };
  }, [router, searchParams, section]);

  return (
    <div className="grid min-h-full place-items-center bg-[#141414] px-6 text-[13px] text-[#9a9a9a]">
      {error ?? "Ouverture du workspace projet…"}
    </div>
  );
}
