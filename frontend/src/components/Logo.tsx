import { ZyliadWordmark } from "@/components/ZyliadWordmark";
import { cn } from "@/lib/utils";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center">
      <ZyliadWordmark className={compact ? "h-[1.15rem]" : undefined} />
      <span className="sr-only">Zyliad</span>
    </div>
  );
}

export function LogoMark({ className }: { className?: string }) {
  return <ZyliadWordmark className={cn("h-6", className)} />;
}
