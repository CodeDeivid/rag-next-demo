import { useFormatter, useTranslations } from "next-intl";
import type { RagTrace } from "@/features/rag/types";

/** Every candidate on a 0–100% line, with the minimum score marked. */
export function SearchDistribution({ trace }: { trace: RagTrace }) {
  const t = useTranslations("chat.sources");
  const f = useFormatter();
  const pct = (v: number) => `${Math.max(0, Math.min(1, v)) * 100}%`;
  return (
    <section
      aria-labelledby="dist-title"
      className="relative rounded-xl border bg-card px-3.5 pt-3 pb-3"
    >
      <h3 id="dist-title" className="flex items-baseline justify-between text-sm font-semibold">
        {t("distTitle")}
        <span className="text-xs font-normal text-muted-foreground">
          {t("distCandidates", { count: trace.scores.length })}
        </span>
      </h3>
      <div className="relative mx-1 mt-8 h-8" aria-hidden>
        <div className="absolute inset-x-0 top-4 h-0.5 rounded bg-border" />
        <div
          className="absolute top-0 bottom-0 border-l-2 border-dashed border-primary"
          style={{ left: pct(trace.minScore) }}
        >
          <span className="absolute -top-6 left-1 text-xs font-medium whitespace-nowrap text-primary">
            {t("minScore")} {f.number(trace.minScore, { style: "percent" })}
          </span>
        </div>
        {trace.scores.map((s, i) => (
          <span
            key={i}
            className={`absolute top-[0.6875rem] size-3.5 -translate-x-1/2 rounded-full border-2 border-card ${s.used ? "bg-primary ring-1 ring-primary" : "bg-border ring-1 ring-border"}`}
            style={{ left: pct(s.score) }}
          />
        ))}
      </div>
      <div className="mx-1 mt-0.5 flex justify-between text-xs text-muted-foreground" aria-hidden>
        <span>0%</span>
        <span>100%</span>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{t("distHint")}</p>
      <ul className="sr-only">
        {trace.scores.map((s, i) => (
          <li key={i}>
            {f.number(s.score, { style: "percent" })} {s.used ? "✓" : "–"}
          </li>
        ))}
      </ul>
    </section>
  );
}
