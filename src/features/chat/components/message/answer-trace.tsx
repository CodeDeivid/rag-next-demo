import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ChevronDown, Clock } from "lucide-react";
import type { RagTrace } from "@/features/rag/types";
import { cn } from "cn";

const fmtMs = (ms: number, f: ReturnType<typeof useFormatter>) =>
  ms < 1000 ? `${f.number(ms)} ms` : `${f.number(ms / 1000, { maximumFractionDigits: 1 })} s`;

export function AnswerTrace({ trace, defaultOpen }: { trace: RagTrace; defaultOpen: boolean }) {
  const t = useTranslations("chat.trace");
  const f = useFormatter();
  const [open, setOpen] = useState(defaultOpen);
  const used = trace.scores.filter((s) => s.used).length;
  const total = trace.searchMs + trace.answerMs + (trace.verifyMs ?? 0);
  const steps = [
    { label: t("search"), ms: trace.searchMs },
    { label: t("read", { count: trace.scores.length, used }), ms: null },
    { label: t("write"), ms: trace.answerMs },
    ...(trace.verifyMs !== null ? [{ label: t("verify"), ms: trace.verifyMs }] : []),
  ];
  return (
    <div className="mb-4 overflow-hidden rounded-xl border bg-muted/50 text-sm">
      <button
        type="button"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        className="flex w-full items-center gap-2 px-3 py-2 text-left font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Clock className="size-4 text-muted-foreground" aria-hidden />
        {t("title")}
        <span className="ml-auto font-normal text-muted-foreground tabular-nums">
          {fmtMs(total, f)}
        </span>
        <ChevronDown
          className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-180")}
          aria-hidden
        />
      </button>
      {open && (
        <ol className="relative flex flex-col gap-1 border-t px-3 py-2.5">
          <span aria-hidden className="absolute top-5 bottom-5 left-[1.05rem] w-px bg-border" />
          {steps.map((s) => (
            <li key={s.label} className="relative flex items-center gap-3">
              <span
                aria-hidden
                className="z-10 ml-1 size-2 rounded-full bg-success ring-4 ring-muted"
              />
              <span>{s.label}</span>
              {s.ms !== null && (
                <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                  {fmtMs(s.ms, f)}
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
