import { useFormatter, useTranslations } from "next-intl";
import { SearchDistribution } from "@/features/chat/components/sources/search-distribution";
import type { RagTrace } from "@/features/rag/types";

export function InspectorTab({ trace }: { trace: RagTrace | undefined }) {
  const t = useTranslations("chat");
  const f = useFormatter();
  if (!trace) return <p className="text-sm text-muted-foreground">{t("inspector.empty")}</p>;
  const ms = (v: number) =>
    v < 1000 ? `${f.number(v)} ms` : `${f.number(v / 1000, { maximumFractionDigits: 1 })} s`;
  const rows = [
    [t("trace.search"), trace.searchMs],
    [t("trace.write"), trace.answerMs],
    ...(trace.verifyMs !== null ? [[t("trace.verify"), trace.verifyMs] as const] : []),
  ] as const;
  const total = trace.searchMs + trace.answerMs + (trace.verifyMs ?? 0);
  return (
    <div className="flex flex-col gap-3">
      {trace.model && (
        <div className="flex items-center justify-between rounded-xl border bg-card px-3.5 py-2.5 text-sm">
          <span className="text-muted-foreground">{t("inspector.model")}</span>
          <span className="flex items-center gap-2 font-medium">
            <span aria-hidden className="size-2 rounded-full bg-success" />
            {trace.model.replace(/:free$/, "")}
          </span>
        </div>
      )}
      <section aria-label={t("inspector.steps")} className="rounded-xl border bg-card px-3.5 py-3">
        <h3 className="text-sm font-semibold">{t("inspector.steps")}</h3>
        <dl className="mt-2 flex flex-col gap-1.5 text-sm">
          {rows.map(([label, v]) => (
            <div key={label} className="flex items-baseline justify-between gap-3">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="tabular-nums">{ms(v)}</dd>
            </div>
          ))}
          <div className="flex items-baseline justify-between border-t pt-1.5 font-medium">
            <dt>{t("inspector.total")}</dt>
            <dd className="tabular-nums">{ms(total)}</dd>
          </div>
        </dl>
      </section>
      <SearchDistribution trace={trace} />
    </div>
  );
}
