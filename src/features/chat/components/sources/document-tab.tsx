import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { RetrievedChunk } from "@/features/rag/types";
import { cn } from "cn";

type Loaded = {
  id: string;
  name: string;
  chunks: { id: string; chunkIndex: number; content: string }[];
};

/** The whole document behind a cited source, with the cited excerpts marked and a map of all its excerpts. */
export function DocumentTab({
  sources,
  focusId,
}: {
  sources: RetrievedChunk[];
  /** Document to open first, e.g. from "Open in document" on a source card. */
  focusId?: string;
}) {
  const t = useTranslations("chat.viewer");
  const docs = sources.filter(
    (c, i, a) => c.documentId && a.findIndex((x) => x.documentId === c.documentId) === i,
  );
  const [pickedState, setPicked] = useState<string | null>(null);
  const picked = pickedState ?? focusId ?? null;
  const documentId =
    picked && docs.some((d) => d.documentId === picked) ? picked : docs[0]?.documentId;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (!documentId) return;
    const ctrl = new AbortController();
    fetch(`/api/documents/${documentId}/chunks`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("failed"))))
      .then((body: Omit<Loaded, "id">) => setLoaded({ id: documentId, ...body }))
      .catch((e: unknown) => {
        if (!(e instanceof DOMException && e.name === "AbortError")) setFailed(documentId);
      });
    return () => ctrl.abort();
  }, [documentId]);

  if (!documentId) return <p className="text-sm text-muted-foreground">{t("empty")}</p>;
  if (failed === documentId) return <p className="text-sm text-destructive">{t("error")}</p>;
  if (loaded?.id !== documentId)
    return (
      <p className="text-sm text-muted-foreground" role="status">
        {t("loading")}
      </p>
    );

  const cited = new Set(sources.filter((c) => c.documentId === documentId).map((c) => c.id));
  return (
    <div className="flex flex-col gap-3">
      {docs.length > 1 && (
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t("pick")}
          <select
            value={documentId}
            onChange={(e) => setPicked(e.target.value)}
            className="h-9 rounded-lg border bg-card px-2 text-sm text-foreground"
          >
            {docs.map((d) => (
              <option key={d.documentId} value={d.documentId}>
                {d.documentName}
              </option>
            ))}
          </select>
        </label>
      )}
      <h3 className="truncate text-sm font-semibold" title={loaded.name}>
        {loaded.name}
      </h3>
      <div aria-label={t("map")} className="flex gap-1" role="img">
        {loaded.chunks.map((c) => (
          <span
            key={c.id}
            title={`#${c.chunkIndex}`}
            className={cn("h-2 flex-1 rounded-full", cited.has(c.id) ? "bg-primary" : "bg-border")}
          />
        ))}
      </div>
      <ol className="flex flex-col gap-2">
        {loaded.chunks.map((c) => (
          <li
            key={c.id}
            className={cn(
              "rounded-xl border bg-card p-3 text-sm whitespace-pre-line text-foreground/80",
              cited.has(c.id) && "border-primary bg-highlight/60 text-foreground",
            )}
          >
            <span className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
              #{c.chunkIndex}
              {cited.has(c.id) && <span className="font-medium text-primary">{t("cited")}</span>}
            </span>
            {c.content}
          </li>
        ))}
      </ol>
    </div>
  );
}
