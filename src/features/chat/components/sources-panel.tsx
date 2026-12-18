import { useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { BookOpen, ChevronDown } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { DocumentTab } from "@/features/chat/components/sources/document-tab";
import { InspectorTab } from "@/features/chat/components/sources/inspector-tab";
import { SearchDistribution } from "@/features/chat/components/sources/search-distribution";
import { SourceCard } from "@/features/chat/components/sources/source-card";
import { useHoveredCitation } from "@/features/chat/hooks/use-hovered-citation";
import type { RagUIMessage, RetrievedChunk } from "@/features/rag/types";

/** Citation n to bring into view; `key` changes on every click so the same n can flash again. */
export type SourceHighlight = { n: number; key: number };

export function getSources(message: RagUIMessage): RetrievedChunk[] | null {
  const part = message.parts.find((p) => p.type === "data-sources");
  return part ? part.data.chunks : null;
}

type SourcesPanelProps = {
  /** The assistant message whose sources are shown, or null before the first answer. */
  message: RagUIMessage | null;
  isLatest: boolean;
  /** The selected answer is still streaming, so its sources may not have arrived yet. */
  pending: boolean;
  /** Pinned by a citation click. */
  highlight: SourceHighlight | null;
  /** Inside a mobile sheet: no card chrome, fills the sheet. */
  bare: boolean;
};

export function SourcesPanel({ message, isLatest, pending, highlight, bare }: SourcesPanelProps) {
  const t = useTranslations("chat.sources");
  const f = useFormatter();
  const trace = message?.parts.find((p) => p.type === "data-trace")?.data;
  const chunks = message ? getSources(message) : null;
  const listRef = useRef<HTMLOListElement>(null);
  const [tab, setTab] = useState<"sources" | "inspector" | "document">("sources");
  const [viewerDoc, setViewerDoc] = useState<string | undefined>();
  // A citation click always brings the cards back (store-previous-value pattern, no effect).
  const [seenKey, setSeenKey] = useState(highlight?.key ?? 0);
  if ((highlight?.key ?? 0) !== seenKey) {
    setSeenKey(highlight?.key ?? 0);
    setTab("sources");
  }
  const hovered = useHoveredCitation(message?.id ?? null);
  const active = hovered ?? highlight?.n ?? null;

  useEffect(() => {
    if (active === null) return;
    const card = listRef.current?.querySelector<HTMLElement>(`[data-source="${active}"]`);
    if (!card) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    card.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest" });
  }, [active, highlight?.key]);

  // A click (not a hover) moves focus so keyboard users land on the excerpt they asked for.
  useEffect(() => {
    if (!highlight) return;
    listRef.current
      ?.querySelector<HTMLElement>(`[data-source="${highlight.n}"]`)
      ?.focus({ preventScroll: true });
  }, [highlight]);

  return (
    <section
      aria-labelledby="sources-title"
      className={cn(
        "flex min-h-0 w-full flex-col",
        bare ? "h-full max-h-[85dvh]" : "rounded-xl border bg-card",
      )}
    >
      <h2 id="sources-title" className="sr-only">
        {t("title")}
      </h2>
      <div
        role="tablist"
        aria-label={t("tabsLabel")}
        className={cn(
          "mx-4 mt-4 mb-1 flex gap-0.5 rounded-lg bg-muted p-0.5",
          bare && "mr-14 lg:mr-4",
        )}
      >
        {(["sources", "inspector", "document"] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls="side-tabpanel"
            onClick={() => setTab(id)}
            className={cn(
              "flex-1 rounded-md px-2 py-1 text-sm font-medium text-muted-foreground transition-colors duration-150 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              tab === id && "bg-card text-foreground shadow-xs",
            )}
          >
            {t(`tab.${id}`)}
          </button>
        ))}
      </div>

      <div
        id="side-tabpanel"
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
        className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(env(safe-area-inset-bottom),1rem)]"
      >
        {tab === "sources" && chunks && (
          <p className="flex items-baseline justify-between py-2.5 text-sm text-muted-foreground">
            <span>{t("used", { count: chunks.length })}</span>
            <span>{t("relevance")}</span>
          </p>
        )}
        {message && <span className="sr-only">{isLatest ? t("latest") : t("selected")}</span>}
        {tab === "inspector" ? (
          <InspectorTab trace={trace} />
        ) : tab === "document" ? (
          <DocumentTab sources={chunks ?? []} focusId={viewerDoc} />
        ) : !message ? (
          <div className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">
            <BookOpen className="mx-auto mb-2 size-5" aria-hidden />
            {t("empty")}
          </div>
        ) : chunks === null ? (
          pending ? (
            <div aria-busy="true" aria-label={t("searching")} className="flex flex-col gap-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="rounded-xl border p-3">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="mt-3 h-1.5 w-full" />
                  <Skeleton className="mt-3 h-3 w-full" />
                  <Skeleton className="mt-1.5 h-3 w-5/6" />
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t("none")}</p>
          )
        ) : chunks.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noMatches")}</p>
        ) : (
          <ol ref={listRef} className="flex flex-col gap-3">
            {chunks.map((chunk, i) => (
              <li key={chunk.id}>
                <SourceCard
                  chunk={chunk}
                  n={i + 1}
                  highlighted={active === i + 1}
                  onOpenDocument={() => {
                    setViewerDoc(chunk.documentId);
                    setTab("document");
                  }}
                />
              </li>
            ))}
          </ol>
        )}
        {tab === "sources" && trace && trace.scores.some((x) => !x.used) && (
          <div className="mt-4">
            <p className="mb-1.5 text-sm text-muted-foreground">{t("outside")}</p>
            <details className="group rounded-xl border border-dashed px-3 py-2.5 text-sm text-muted-foreground">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                <span>
                  {t("belowCount", {
                    count: trace.scores.filter((x) => !x.used).length,
                    min: f.number(trace.minScore, { style: "percent" }),
                  })}
                </span>
                <ChevronDown
                  className="size-4 shrink-0 transition-transform group-open:rotate-180"
                  aria-hidden
                />
              </summary>
              <p className="mt-2 text-xs tabular-nums">
                {trace.scores
                  .filter((x) => !x.used)
                  .map((x) => f.number(x.score, { style: "percent" }))
                  .join(" · ")}
              </p>
            </details>
          </div>
        )}
        {tab === "sources" && trace && chunks && chunks.length > 0 && (
          <div className="mt-4">
            <SearchDistribution trace={trace} />
          </div>
        )}
      </div>
    </section>
  );
}
