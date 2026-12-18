import { useState } from "react";
import { Check, Copy, MessageSquare } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { messageText } from "@/features/chat/components/message/message-text";
import type { RagUIMessage } from "@/features/rag/types";

type ShellBarProps = { messages: RagUIMessage[]; documentCount: number | null; model: string };

/** Title row of the desktop panel: conversation title, how many documents are in scope, model, copy. */
export function ShellBar({ messages, documentCount, model }: ShellBarProps) {
  const t = useTranslations("chat");
  const [copied, setCopied] = useState(false);
  const first = messages.find((m) => m.role === "user");

  async function copy() {
    const md = messages
      .map((m) => `**${m.role === "user" ? t("you") : t("assistant")}** ${messageText(m)}`)
      .join("\n\n");
    await navigator.clipboard.writeText(md);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="hidden h-13 shrink-0 items-center gap-3 border-b px-4 lg:flex">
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
          <Button
            variant="outline"
            size="icon"
            aria-label={copied ? t("shell.copied") : t("shell.copy")}
            onClick={() => void copy()}
          >
            {copied ? <Check /> : <Copy />}
          </Button>
        )}
      </div>
    </div>
  );
}
