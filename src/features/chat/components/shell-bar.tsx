import { useState } from "react";
import { Check, Copy, MessageSquare, PanelLeft, Share2, SlidersHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { messageText } from "@/features/chat/components/message/message-text";
import type { RagUIMessage } from "@/features/rag/types";

type ShellBarProps = {
  messages: RagUIMessage[];
  documentCount: number | null;
  model: string;
  sidebarHidden: boolean;
  onShowSidebar: () => void;
  panelOpen: boolean;
  onTogglePanel: () => void;
};

/** Title row of the desktop panel: conversation title, how many documents are in scope, model, copy. */
export function ShellBar({
  messages,
  documentCount,
  model,
  sidebarHidden,
  onShowSidebar,
  panelOpen,
  onTogglePanel,
}: ShellBarProps) {
  const t = useTranslations("chat");
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(false);
  const first = messages.find((m) => m.role === "user");

  const markdown = () =>
    messages
      .map((m) => `**${m.role === "user" ? t("you") : t("assistant")}** ${messageText(m)}`)
      .join("\n\n");

  async function copy() {
    await navigator.clipboard.writeText(markdown());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  // The conversation is private to the session, so sharing sends the text, not a link.
  async function share() {
    const text = markdown();
    try {
      if (navigator.share) await navigator.share({ title: first ? messageText(first) : "", text });
      else await navigator.clipboard.writeText(text);
    } catch {
      return; // the user closed the share sheet
    }
    setShared(true);
    setTimeout(() => setShared(false), 2000);
  }

  return (
    <div className="hidden h-13 shrink-0 items-center gap-3 border-b px-4 lg:flex">
      {sidebarHidden && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("sidebar.expand")}
          onClick={onShowSidebar}
        >
          <PanelLeft />
        </Button>
      )}
      <MessageSquare className="size-4 text-muted-foreground" aria-hidden />
      <p className="min-w-0 truncate text-sm font-semibold">
        {first ? messageText(first) : t("shell.newTitle")}
      </p>
      {documentCount !== null && (
        <span className="shrink-0 text-sm text-muted-foreground">
          {t("shell.documents", { count: documentCount })}
        </span>
      )}
      <div className="ml-auto flex items-center gap-2">
        {model && (
          <span className="flex h-7 items-center gap-2 rounded-full border bg-muted/50 px-3 text-xs font-medium">
            <span aria-hidden className="size-1.5 rounded-full bg-success" />
            {model.replace(/:free$/, "")}
          </span>
        )}
        {messages.length > 0 && (
          <>
            <Button variant="outline" onClick={() => void share()}>
              {shared ? <Check /> : <Share2 />}
              {shared ? t("shell.shared") : t("shell.share")}
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label={copied ? t("shell.copied") : t("shell.copy")}
              onClick={() => void copy()}
            >
              {copied ? <Check /> : <Copy />}
            </Button>
          </>
        )}
        <Button
          variant="outline"
          size="icon"
          aria-label={t("shell.panel")}
          aria-pressed={panelOpen}
          onClick={onTogglePanel}
        >
          <SlidersHorizontal />
        </Button>
      </div>
    </div>
  );
}
