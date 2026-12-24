import { cn } from "@/lib/utils";

const palettes = [
  "from-[#1a2744] via-[#3d1f4d] to-[#0f1113]",
  "from-[#1c3a2e] via-[#16324a] to-[#0f1113]",
  "from-[#3a2416] via-[#4a1c2a] to-[#0f1113]",
  "from-[#1b2a4a] via-[#243018] to-[#0f1113]",
  "from-[#2a1840] via-[#1a3048] to-[#0f1113]",
  "from-[#3a2a12] via-[#1d2c22] to-[#0f1113]",
];

export function MediaVisual({
  title,
  index = 0,
  className,
  hideTitle = false,
}: {
  title: string;
  index?: number;
  className?: string;
  hideTitle?: boolean;
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden bg-gradient-to-br",
        palettes[index % palettes.length],
        className,
      )}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(209,254,23,0.18),transparent_42%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_80%,rgba(255,255,255,0.08),transparent_36%)]" />
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" />
      {title && !hideTitle ? (
        <div className="absolute bottom-3 left-3 right-3">
          <p className="hf-display text-sm uppercase tracking-wide text-white md:text-base">
            {title}
          </p>
        </div>
      ) : null}
    </div>
  );
}
