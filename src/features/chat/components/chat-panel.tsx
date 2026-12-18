import { useEffect, useRef, useState } from "react";
import type { UseChatHelpers } from "@ai-sdk/react";
import { useTranslations } from "next-intl";
import { useReducedMotion } from "motion/react";
import * as motion from "motion/react-m";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Loader2,
  Paperclip,
  ScanSearch,
  Library,
  RotateCcw,
  Search,
  Sparkles,
  Square,
} from "lucide-react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AssistantMessage } from "@/features/chat/components/message/assistant-message";
import { messageText } from "@/features/chat/components/message/message-text";
import { getSources } from "@/features/chat/components/sources-panel";
import { useChatShortcuts } from "@/features/chat/hooks/use-chat-shortcuts";
import { ACCEPTED_EXTENSIONS } from "@/features/chat/hooks/use-documents";
import { RATE_LIMIT_ERROR, TIMEOUT_ERROR, type RagUIMessage } from "@/features/rag/types";

type Phase = "searching" | "writing" | "streaming" | "idle";

// Pixels from the bottom that still count as "at the latest message".
const NEAR_BOTTOM = 80;

/** Error code to message key. The chat route sends JSON `{error, code}` or the rate-limit text. */
function errorKey(error: Error) {
  if (error.message === RATE_LIMIT_ERROR) return "rateLimited";
  if (error.message === TIMEOUT_ERROR) return "timeout";
  try {
    const code = (JSON.parse(error.message) as { code?: string }).code;
    if (code === "no_session") return "noSession";
    if (code === "invalid_input" || code === "empty_question") return "invalidInput";
  } catch {
    // Plain text from the stream: never shown raw.
  }
  return "generic";
}

type ChatPanelProps = {
  chat: UseChatHelpers<RagUIMessage>;
  hasDocuments: boolean | null;
  selectedId: string | null;
  /** null = follow the latest answer. */
  onSelect: (messageId: string | null) => void;
  onCite: (messageId: string, n: number) => void;
  /** Mobile: open the sources sheet for this answer. */
  onShowSources: (messageId: string) => void;
  /** Files picked with the paperclip go to the same upload queue as the documents panel. */
  onAttach: (files: File[]) => void;
};

export function ChatPanel({
  chat,
  hasDocuments,
  selectedId,
  onSelect,
  onCite,
  onShowSources,
  onAttach,
}: ChatPanelProps) {
  const t = useTranslations("chat");
  const reduceMotion = useReducedMotion();
  const { messages, sendMessage, status, stop, error, regenerate } = chat;
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const busy = status === "submitted" || status === "streaming";
  const last = messages.at(-1);

  const lastAssistant = last?.role === "assistant" ? last : null;
  const phase: Phase = !busy
    ? "idle"
    : !lastAssistant || !getSources(lastAssistant)
      ? "searching"
      : !messageText(lastAssistant)
        ? "writing"
        : "streaming";

  // Seconds since the question was sent, so a slow free model does not look frozen.
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!busy) return;
    const start = Date.now();
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => {
      clearInterval(id);
      setElapsed(0);
    };
  }, [busy]);
  const foundCount = lastAssistant ? (getSources(lastAssistant)?.length ?? 0) : 0;

  // Announce phase changes only (React's "store previous value" pattern), never the streamed text.
  const [stopping, setStopping] = useState(false);
  const [prevPhase, setPrevPhase] = useState(phase);
  const [announcement, setAnnouncement] = useState("");
  if (phase !== prevPhase) {
    setPrevPhase(phase);
    if (phase === "searching" || phase === "writing") setAnnouncement(t(`status.${phase}`));
    // Errors are announced by the role="alert" box, so stay quiet then.
    else if (phase === "idle" && !error)
      setAnnouncement(t(stopping ? "status.stopped" : "status.done"));
    if (phase === "idle") setStopping(false);
  }

  function handleStop() {
    setStopping(true);
    void stop();
  }

  useChatShortcuts({ inputRef, busy, onStop: handleStop });
  const fileRef = useRef<HTMLInputElement>(null);

  // Follow new content only while the reader is at the bottom; scrolling up pauses it.
  const [atBottom, setAtBottom] = useState(true);
  useEffect(() => {
    const el = scrollRef.current;
    if (el && atBottom) el.scrollTop = el.scrollHeight;
  }, [messages, status, atBottom]);

  function jumpToLatest() {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: reduceMotion ? "auto" : "smooth" });
    setAtBottom(true);
  }

  function send(text: string) {
    if (!text.trim() || busy) return;
    onSelect(null);
    setAtBottom(true);
    void sendMessage({ text: text.trim() });
  }

  function submit() {
    if (!input.trim() || busy) return;
    send(input);
    setInput("");
  }

  const examples = t.raw("empty.examples") as string[];
  const asked = new Set(messages.filter((m) => m.role === "user").map((m) => messageText(m)));
  // Suggestions are the example questions not asked yet: no extra model call, no quota spent.
  const followUps =
    !busy && !error && lastAssistant && messageText(lastAssistant)
      ? examples.filter((q) => !asked.has(q)).slice(0, 2)
      : [];
  const enter = reduceMotion ? false : { opacity: 0, y: 8 };

  return (
    <section
      id="chat"
      aria-labelledby="chat-title"
      className="relative flex min-h-0 flex-col bg-background lg:bg-transparent"
    >
      <h2 id="chat-title" className="sr-only">
        {t("title")}
      </h2>

      <div
        ref={scrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM);
        }}
        className="min-h-0 flex-1 overflow-y-auto px-4 py-4 lg:px-5"
      >
        {messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-xl flex-col justify-center gap-4 py-6">
            <Sparkles className="size-6 text-primary" aria-hidden />
            <p className="text-lg font-medium text-balance">{t("empty.intro")}</p>
            {hasDocuments === false ? (
              <p className="text-sm text-muted-foreground">{t("empty.noDocuments")}</p>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">{t("empty.preloaded")}</p>
                <ul className="flex flex-col gap-2">
                  {examples.map((q) => (
                    <li key={q}>
                      <button
                        type="button"
                        onClick={() => send(q)}
                        className="w-full rounded-xl border bg-card px-4 py-3 text-left text-sm transition-colors duration-150 outline-none hover:border-primary/50 hover:bg-highlight focus-visible:ring-3 focus-visible:ring-ring/50"
                      >
                        {q}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        ) : (
          <ol className="mx-auto flex max-w-2xl flex-col gap-2" aria-label={t("conversation")}>
            {messages.map((m, i) => {
              const text = messageText(m);
              return (
                <motion.li
                  key={m.id}
                  initial={enter}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  className={m.role === "user" ? "w-full" : "w-full"}
                >
                  {m.role === "user" ? (
                    <p className="pt-6 text-xl leading-snug font-semibold tracking-tight text-balance whitespace-pre-wrap">
                      <span className="sr-only">{t("you")} </span>
                      {text}
                    </p>
                  ) : (
                    <AssistantMessage
                      message={m}
                      question={i > 0 ? messageText(messages[i - 1]) : ""}
                      streaming={busy && m === last}
                      busy={busy}
                      failed={!!error && m === last}
                      selected={m.id === selectedId}
                      onSelect={() => onSelect(m.id)}
                      onCite={onCite}
                      onShowSources={onShowSources}
                      onRegenerate={() => void regenerate({ messageId: m.id })}
                    />
                  )}
                </motion.li>
              );
            })}
          </ol>
        )}

        {followUps.length > 0 && (
          <section aria-label={t("followUps.title")} className="mx-auto mt-2 max-w-2xl">
            <ul>
              {followUps.map((q) => (
                <li key={q} className="border-b">
                  <button
                    type="button"
                    onClick={() => send(q)}
                    className="flex w-full items-center gap-2.5 py-2.5 text-left text-sm outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    {q}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(phase === "searching" || phase === "writing") && (
          <div className="mx-auto mt-3 max-w-2xl text-sm text-muted-foreground" aria-hidden>
            <p className="flex items-center gap-2">
              <Loader2 className="size-4 shrink-0 motion-safe:animate-spin" />
              <span>
                {phase === "writing" && foundCount > 0
                  ? t("status.foundWriting", { count: foundCount })
                  : t(`status.${phase}`)}
              </span>
              {elapsed >= 3 && <span className="whitespace-nowrap tabular-nums">{elapsed} s</span>}
            </p>
            {elapsed >= 12 && phase === "writing" && (
              <p className="mt-1 pl-6 text-xs">{t("status.slowHint")}</p>
            )}
          </div>
        )}

        {error && (
          <Alert variant="destructive" className="mx-auto mt-4 max-w-2xl">
            <AlertCircle />
            <AlertTitle>{t("error.title")}</AlertTitle>
            <AlertDescription>
              {t(`error.${errorKey(error)}`)}
              {lastAssistant && messageText(lastAssistant) ? ` ${t("error.partialKept")}` : ""}
            </AlertDescription>
            <AlertAction>
              <Button size="sm" variant="outline" onClick={() => void regenerate()}>
                <RotateCcw /> {t("error.retry")}
              </Button>
            </AlertAction>
          </Alert>
        )}
      </div>

      {!atBottom && messages.length > 0 && (
        <Button
          size="sm"
          variant="outline"
          onClick={jumpToLatest}
          className="absolute bottom-28 left-1/2 z-10 -translate-x-1/2 rounded-full bg-background shadow-float"
        >
          <ArrowDown /> {t("jumpToLatest")}
        </Button>
      )}

      <div className="shrink-0 px-4 pt-2 pb-[max(env(safe-area-inset-bottom),0.75rem)] lg:px-5 lg:pb-4">
        <p className="sr-only" role="status" aria-live="polite">
          {announcement}
        </p>
        <form
          className="mx-auto flex max-w-2xl flex-col rounded-2xl border bg-card p-2 shadow-float transition-shadow duration-150 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/25"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label htmlFor="question" className="sr-only">
            {t("composer.label")}
          </label>
          <Textarea
            ref={inputRef}
            id="question"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              // isComposing: don't send while an IME is still composing a character.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder={t("composer.placeholder")}
            aria-describedby="question-hint"
            // ~6 lines, then it scrolls.
            className="max-h-38 min-h-11 resize-none border-0 bg-transparent shadow-none ring-0 focus-visible:ring-0 dark:bg-transparent"
            rows={1}
          />
          <div className="flex items-center gap-2 px-1">
            <input
              ref={fileRef}
              type="file"
              multiple
              hidden
              accept={ACCEPTED_EXTENSIONS.join(",")}
              onChange={(e) => {
                onAttach(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-9 rounded-xl"
              aria-label={t("composer.attach")}
              onClick={() => fileRef.current?.click()}
            >
              <Paperclip />
            </Button>
            <span className="hidden items-center gap-1.5 rounded-lg border px-2.5 py-1 text-sm sm:flex">
              <Library className="size-4 text-muted-foreground" aria-hidden />
              {t("composer.scopeAll")}
            </span>
            <span className="hidden items-center gap-1.5 rounded-lg bg-highlight px-2.5 py-1 text-sm font-medium text-foreground md:flex">
              <ScanSearch className="size-4" aria-hidden />
              {t("composer.mode")}
            </span>
            <p id="question-hint" className="ml-auto hidden text-xs text-muted-foreground sm:block">
              {t("composer.hintShort")}
            </p>
            {busy ? (
              <Button
                type="button"
                size="icon-lg"
                variant="outline"
                className="size-9 rounded-xl"
                onClick={handleStop}
                aria-label={t("composer.stop")}
                aria-keyshortcuts="Escape"
              >
                <Square className="fill-current" />
              </Button>
            ) : (
              <Button
                type="submit"
                size="icon-lg"
                className="size-9 rounded-xl"
                disabled={!input.trim()}
                aria-label={t("composer.send")}
              >
                <ArrowUp />
              </Button>
            )}
          </div>
        </form>
      </div>
    </section>
  );
}
