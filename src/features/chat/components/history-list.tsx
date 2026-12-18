import { useState, type RefObject } from "react";
import { FolderOpen, Gauge, Plus, Search, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { ConversationSummary } from "@/features/rag/types";
import { cn } from "cn";

type HistoryListProps = {
  conversations: ConversationSummary[];
  activeId: string;
  onNew: () => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  /** New conversation is pointless while the current one is empty. */
  canStartNew: boolean;
  /** Epoch ms used to group by day. */
  now: number;
  searchRef: RefObject<HTMLInputElement | null>;
  isMac: boolean;
  onDocuments: () => void;
};

function Kbd({ children }: { children: string }) {
  return (
    <kbd
      aria-hidden
      className="ml-auto hidden rounded border bg-muted/60 px-1.5 font-sans text-[0.6875rem] font-medium text-muted-foreground lg:inline"
    >
      {children}
    </kbd>
  );
}

const DAY = 24 * 60 * 60 * 1000;

function groupOf(updatedAt: string, now: number) {
  const d = new Date(updatedAt);
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (d.getTime() >= start.getTime()) return "today";
  if (d.getTime() >= start.getTime() - DAY) return "yesterday";
  return "earlier";
}

export function HistoryList({
  conversations,
  activeId,
  onNew,
  onOpen,
  onDelete,
  canStartNew,
  now,
  searchRef,
  isMac,
  onDocuments,
}: HistoryListProps) {
  const t = useTranslations("chat.history");
  const tn = useTranslations("common.nav");
  const [query, setQuery] = useState("");
  const shown = conversations.filter((c) =>
    c.title.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const groups = (["today", "yesterday", "earlier"] as const)
    .map((key) => ({ key, items: shown.filter((c) => groupOf(c.updatedAt, now) === key) }))
    .filter((g) => g.items.length > 0);

  return (
    <nav aria-label={t("title")} className="flex min-h-0 flex-col gap-1 px-3 pt-3 pr-14 lg:pr-3">
      <label className="flex items-center gap-2 rounded-lg border bg-card px-2.5 py-1.5 text-sm text-muted-foreground focus-within:ring-3 focus-within:ring-ring/40">
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="sr-only">{t("search")}</span>
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("search")}
          aria-keyshortcuts={isMac ? "Meta+K" : "Control+K"}
          className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
        />
        <Kbd>{isMac ? "⌘K" : "Ctrl K"}</Kbd>
      </label>
      <button
        type="button"
        disabled={!canStartNew}
        onClick={onNew}
        className="mt-1 flex items-center gap-2.5 rounded-lg border bg-card px-2.5 py-1.5 text-sm font-medium outline-none hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
      >
        <Plus className="size-4 text-primary" aria-hidden /> {t("new")}
        <Kbd>C</Kbd>
      </button>
      <button
        type="button"
        onClick={onDocuments}
        className="hidden items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm font-medium outline-none hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/50 lg:flex"
      >
        <FolderOpen className="size-4 text-muted-foreground" aria-hidden /> {t("documents")}
        <Kbd>GD</Kbd>
      </button>
      <Link
        href="/quality"
        className="hidden items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm font-medium outline-none hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/50 lg:flex"
      >
        <Gauge className="size-4 text-muted-foreground" aria-hidden /> {tn("quality")}
        <Kbd>GQ</Kbd>
      </Link>
      <div className="max-h-64 min-h-0 overflow-y-auto">
        {groups.length === 0 ? (
          <p className="px-2 pt-3 text-xs text-muted-foreground">{t("empty")}</p>
        ) : (
          groups.map((g) => (
            <section key={g.key} aria-label={t(g.key)}>
              <h3 className="px-2 pt-3 pb-1 text-xs font-medium text-muted-foreground">
                {t(g.key)}
              </h3>
              <ul className="flex flex-col">
                {g.items.map((c) => (
                  <li key={c.id} className="group/item relative">
                    <button
                      type="button"
                      onClick={() => onOpen(c.id)}
                      aria-current={c.id === activeId ? "true" : undefined}
                      className={cn(
                        "w-full truncate rounded-lg px-2 py-1.5 pr-8 text-left text-sm transition-colors duration-150 outline-none hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/50",
                        c.id === activeId && "bg-foreground/8 font-medium",
                      )}
                    >
                      {c.title}
                    </button>
                    <button
                      type="button"
                      aria-label={t("delete")}
                      onClick={() => onDelete(c.id)}
                      className="absolute top-1/2 right-1 hidden size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground outline-none group-focus-within/item:flex group-hover/item:flex hover:bg-foreground/10 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:flex"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </nav>
  );
}
