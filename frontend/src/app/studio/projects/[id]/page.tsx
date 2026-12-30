import { redirect } from "next/navigation";
import { workspaceProjectHref } from "@/components/workspace/workspaceNav";

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const generation =
    typeof query.generation === "string"
      ? query.generation
      : Array.isArray(query.generation)
        ? query.generation[0]
        : null;
  redirect(workspaceProjectHref(id, generation));
}
