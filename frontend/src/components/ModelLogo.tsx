import { cn } from "@/lib/utils";

const LOGOS = {
  kling: "/models/kling.svg",
  veo: "/models/veo.svg",
  seedance: "/models/seedance.svg",
} as const;

export type ModelLogoId = keyof typeof LOGOS;

export function ModelLogo({
  id,
  name,
  className,
}: {
  id: ModelLogoId;
  name: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#131416]",
        className,
      )}
    >
      <img
        src={LOGOS[id]}
        alt=""
        width={32}
        height={32}
        className="size-[70%] object-contain"
      />
      <span className="sr-only">{name}</span>
    </span>
  );
}
