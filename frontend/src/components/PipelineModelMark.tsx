import { cn } from "@/lib/utils";
import type { PipelineModel } from "@/lib/pipeline-models";

export function PipelineModelMark({
  model,
  className,
}: {
  model: PipelineModel;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[9px] bg-[#181a1e] text-[10px] font-semibold text-white",
        className,
      )}
    >
      {model.logo ? (
        <img src={model.logo} alt="" width={32} height={32} className="size-[68%] object-contain" />
      ) : (
        model.mark
      )}
      <span className="sr-only">{model.name}</span>
    </span>
  );
}
