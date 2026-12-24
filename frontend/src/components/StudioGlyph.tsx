import type { LucideIcon } from "lucide-react";
import type { IconTone } from "@/lib/studio-icons";
import { cn } from "@/lib/utils";

const tones: Record<IconTone | "neutral", string> = {
  neutral: "bg-white/[0.06] text-[#d4d4d4]",
  lime: "bg-[#d1fe17]/16 text-[#d1fe17]",
  gold: "bg-[#f5c16c]/16 text-[#f0c36a]",
  sky: "bg-[#7dd3fc]/16 text-[#8ad8fb]",
  violet: "bg-[#c4b5fd]/16 text-[#cbbdff]",
  rose: "bg-[#fda4af]/16 text-[#f7b0b8]",
  mint: "bg-[#86efac]/16 text-[#8eefb2]",
};

export function StudioGlyph({
  icon: Icon,
  tone = "neutral",
  active = false,
  size = "md",
  className,
}: {
  icon: LucideIcon;
  tone?: IconTone | "neutral";
  active?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const box =
    size === "lg" ? "h-8 w-8 rounded-[8px]" : size === "sm" ? "h-5 w-5 rounded-[6px]" : "h-5 w-5 rounded-[6px]";
  const iconSize = size === "lg" ? 16 : 13;

  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center",
        box,
        active && tone === "neutral" ? "bg-[#d1fe17]/18 text-[#d1fe17]" : tones[tone],
        className,
      )}
    >
      <Icon size={iconSize} strokeWidth={2} />
    </span>
  );
}
