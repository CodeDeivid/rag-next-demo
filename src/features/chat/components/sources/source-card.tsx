import { useState } from "react";
import { ExternalLink, FileText } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { RetrievedChunk } from "@/features/rag/types";

// Below this the excerpt fits in the clamp, so no expand button.
const LONG_EXCERPT = 280;

type SourceCardProps = {
  chunk: RetrievedChunk;
  n: number;
  highlighted: boolean;
  /** Opens the document tab at the document behind this source. */
  onOpenDocument?: () => void;
};

export function SourceCard({ chunk, n, highlighted, onOpenDocument }: SourceCardProps) {
  const t = useTranslations("chat.sources");
  const format = useFormatter();
  const [expanded, setExpanded] = useState(false);
  const score = Math.max(0, Math.min(1, chunk.score));
  const long = chunk.content.length > LONG_EXCERPT;

  return (
    <article
      data-source={n}
      tabIndex={-1}
      aria-label={t("card", { n, name: chunk.documentName })}
      className={cn(
        "scroll-m-2 rounded-xl border bg-card p-3 transition-colors duration-150 outline-none",
        highlighted && "border-primary ring-3 ring-primary/20",
      )}
    >
      <header className="flex items-center gap-2.5">
        <span
          className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-highlight text-primary"
          aria-hidden
        >
          <FileText className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm leading-tight font-semibold" title={chunk.documentName}>
            {chunk.documentName}
          </h3>
          <p className="text-xs text-muted-foreground">
            <span aria-hidden className="font-medium text-primary">
              [{n}]{" "}
            </span>
            {t("chunk", { index: chunk.chunkIndex })}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1" title={t("similarityHint")}>
          <span className="text-sm font-semibold tabular-nums" aria-hidden>
            {format.number(score, { style: "percent" })}
          </span>
          <div
            role="meter"
            aria-label={t("similarity")}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(score * 100)}
            aria-valuetext={format.number(score, { style: "percent" })}
            className="h-1 w-11 overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full rounded-full bg-primary" style={{ width: `${score * 100}%` }} />
          </div>
        </div>
      </header>

      <p
        id={`source-${chunk.id}`}
        className={cn(
          "mt-2 text-sm whitespace-pre-line text-foreground/80",
          !expanded && "line-clamp-5",
        )}
      >
        {chunk.content}
      </p>
      {long && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={`source-${chunk.id}`}
          onClick={() => setExpanded((e) => !e)}
          className="mt-1 rounded-sm text-xs font-medium text-primary underline-offset-2 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:min-h-11"
        >
          {expanded ? t("showLess") : t("showMore")}
        </button>
      )}
      {onOpenDocument && chunk.documentId && (
        <button
          type="button"
          onClick={onOpenDocument}
          className="mt-2 flex items-center gap-1.5 rounded-sm text-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:min-h-11"
        >
          {t("openDocument")}
          <ExternalLink className="size-3.5" aria-hidden />
        </button>
      )}
    </article>
  );
}
