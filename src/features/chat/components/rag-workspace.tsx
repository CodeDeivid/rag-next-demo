"use client";

import { User } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { LazyMotion } from "motion/react";
import { useTranslations } from "next-intl";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { AppHeader } from "@/features/chat/components/app-header";
import { ChatPanel } from "@/features/chat/components/chat-panel";
import { AppLogo } from "@/features/brand/components/app-logo";
import { LocaleSwitcher } from "@/features/locale/components/locale-switcher";
import { ThemeToggle } from "@/features/theme/components/theme-toggle";
import { Link } from "@/i18n/navigation";
import { ShellBar } from "@/features/chat/components/shell-bar";
import { HistoryList } from "@/features/chat/components/history-list";
import { DocumentPanel } from "@/features/chat/components/document-panel";
import { SourcesPanel, type SourceHighlight } from "@/features/chat/components/sources-panel";
import { useConversations } from "@/features/chat/hooks/use-conversations";
import { messageText } from "@/features/chat/components/message/message-text";
import { useDocuments } from "@/features/chat/hooks/use-documents";
import type { RagUIMessage } from "@/features/rag/types";

/**
 * Owns chat and document state so the panels can share it.
 * Desktop (lg+): documents · chat · sources in three columns.
 * Below lg: the chat fills the screen; documents and sources open as sheets.
 * CSS picks the layout (no JS breakpoint), so server and client render the same thing: no layout shift.
 */
// Animation features load after first paint: the full motion bundle is ~160 KB gzipped.
const loadMotionFeatures = () => import("@/features/chat/motion-features").then((m) => m.default);

const isDesktop = () => window.matchMedia("(min-width: 64rem)").matches;

export function RagWorkspace() {
  const t = useTranslations("common");
  const tc = t;
  const docs = useDocuments();
  const history = useConversations();
  // Created on the first saved answer: a random id during render would be frozen into the prerender.
  const idRef = useRef<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null); // for the sidebar highlight
  const chat = useChat<RagUIMessage>({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
  });
  const [docsOpen, setDocsOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);

  // null = follow the latest answer; set when the user picks an older one.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<SourceHighlight | null>(null);

  // Save once an answer is complete (status goes back to ready), never while streaming.
  const prevStatus = useRef(chat.status);
  useEffect(() => {
    const was = prevStatus.current;
    prevStatus.current = chat.status;
    if (chat.status !== "ready" || (was !== "streaming" && was !== "submitted")) return;
    const first = chat.messages.find((m) => m.role === "user");
    const last = chat.messages.at(-1);
    if (!first || last?.role !== "assistant" || !messageText(last)) return;
    const id = (idRef.current ??= crypto.randomUUID());
    void history.save(id, messageText(first), chat.messages).then(() => setActiveId(id));
  }, [chat.status, chat.messages, history]);

  const newConversation = useCallback(() => {
    void chat.stop();
    chat.setMessages([]);
    idRef.current = null;
    setActiveId(null);
    setSelectedId(null);
    setHighlight(null);
    setDocsOpen(false);
  }, [chat]);

  const openConversation = useCallback(
    async (id: string) => {
      const messages = await history.load(id);
      if (!messages) return;
      void chat.stop();
      chat.setMessages(messages);
      idRef.current = id;
      setActiveId(id);
      setSelectedId(null);
      setHighlight(null);
      setDocsOpen(false);
    },
    [chat, history],
  );

  const deleteConversation = useCallback(
    async (id: string) => {
      await history.remove(id);
      if (id === idRef.current) newConversation();
    },
    [history, newConversation],
  );

  const sidebar = (bare: boolean) => (
    <div className="flex min-h-0 w-full flex-col">
      <div className="hidden items-center px-5 pt-2 pb-1 lg:flex">
        <Link
          href="/"
          className="rounded-md text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <AppLogo className="[&_svg]:text-primary" />
        </Link>
      </div>
      <HistoryList
        conversations={history.conversations}
        now={history.now}
        activeId={activeId ?? ""}
        canStartNew={chat.messages.length > 0}
        onNew={newConversation}
        onOpen={(id) => void openConversation(id)}
        onDelete={(id) => void deleteConversation(id)}
      />
      <div className="mt-3 flex min-h-0 flex-1">
        <DocumentPanel {...docs} bare={bare} />
      </div>
      <div className="hidden items-center gap-2 border-t px-4 py-2.5 lg:flex">
        <span
          aria-hidden
          className="flex size-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground"
        >
          <User className="size-4" />
        </span>
        <span className="min-w-0 truncate text-sm font-medium">{tc("session")}</span>
        <span className="ml-auto flex items-center gap-1">
          <LocaleSwitcher />
          <ThemeToggle />
        </span>
      </div>
    </div>
  );

  const select = useCallback((id: string | null) => {
    setSelectedId(id);
    setHighlight(null);
  }, []);

  // Stable identity: Streamdown memoizes renderers, so the chip keeps the first callback it saw.
  const cite = useCallback((id: string, n: number) => {
    setSelectedId(id);
    setHighlight((h) => ({ n, key: (h?.key ?? 0) + 1 }));
    if (!isDesktop()) setSourcesOpen(true);
  }, []);

  const showSources = useCallback((id: string) => {
    setSelectedId(id);
    setHighlight(null);
    setSourcesOpen(true);
  }, []);

  const assistants = chat.messages.filter((m) => m.role === "assistant");
  const latest = assistants.at(-1) ?? null;
  const selected = assistants.find((m) => m.id === selectedId) ?? latest;
  const busy = chat.status === "submitted" || chat.status === "streaming";

  const sourcesPanel = (bare: boolean) => (
    <SourcesPanel
      message={selected}
      isLatest={selected === latest}
      pending={selected === latest && busy}
      highlight={highlight}
      bare={bare}
    />
  );

  return (
    <LazyMotion features={loadMotionFeatures} strict>
      <div className="flex h-dvh flex-col">
        <a
          href="#question"
          className="sr-only rounded-md bg-background px-3 py-2 text-sm font-medium ring-3 ring-ring/50 focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
        >
          {t("skipToChat")}
        </a>
        <AppHeader
          hideOnDesktop
          onOpenDocuments={() => setDocsOpen(true)}
          onOpenSources={() => setSourcesOpen(true)}
          hasSources={!!selected}
        />
        <main className="grid min-h-0 flex-1 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-3 lg:p-3 2xl:grid-cols-[19rem_minmax(0,1fr)]">
          <div className="hidden min-h-0 lg:flex">{sidebar(true)}</div>
          <div className="flex min-h-0 flex-col lg:overflow-hidden lg:rounded-2xl lg:border lg:bg-card lg:shadow-float">
            <ShellBar
              messages={chat.messages}
              documentCount={docs.documents?.length ?? null}
              model={
                [...chat.messages]
                  .reverse()
                  .flatMap((m) =>
                    m.parts.flatMap((p) => (p.type === "data-trace" ? [p.data.model] : [])),
                  )
                  .at(0) ?? ""
              }
            />
            <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[minmax(0,1fr)_26rem]">
              <ChatPanel
                chat={chat}
                hasDocuments={docs.documents ? docs.documents.length > 0 : null}
                selectedId={selected?.id ?? null}
                onSelect={select}
                onCite={cite}
                onShowSources={showSources}
              />
              <div className="hidden min-h-0 border-l bg-muted/40 lg:flex">
                {sourcesPanel(true)}
              </div>
            </div>
          </div>
        </main>

        {/* Sheets mount their content only while open, so these cost nothing on desktop. */}
        <Sheet open={docsOpen} onOpenChange={setDocsOpen}>
          <SheetContent side="left" className="w-[min(22rem,90vw)] gap-0 p-0">
            <SheetHeader className="sr-only">
              <SheetTitle>{t("mobile.documents")}</SheetTitle>
            </SheetHeader>
            {sidebar(true)}
          </SheetContent>
        </Sheet>
        <Sheet open={sourcesOpen} onOpenChange={setSourcesOpen}>
          <SheetContent side="bottom" className="max-h-[85dvh] gap-0 rounded-t-2xl p-0">
            <SheetHeader className="sr-only">
              <SheetTitle>{t("mobile.sources")}</SheetTitle>
            </SheetHeader>
            {sourcesPanel(true)}
          </SheetContent>
        </Sheet>
      </div>
    </LazyMotion>
  );
}
