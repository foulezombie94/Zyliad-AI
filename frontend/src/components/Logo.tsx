import { cn } from "@/lib/utils";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <div className="grid h-8 w-8 place-items-center rounded-lg bg-[#d1fe17] text-sm font-black text-[#1a1a1a]">
        Z
      </div>
      {!compact && (
        <div className="hf-display text-[15px] tracking-tight text-white">
          Zyliad
        </div>
      )}
    </div>
  );
}

export function LogoMark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "grid h-8 w-8 place-items-center rounded-lg bg-[#d1fe17] text-sm font-black text-[#1a1a1a]",
        className,
      )}
    >
      Z
    </div>
  );
}
