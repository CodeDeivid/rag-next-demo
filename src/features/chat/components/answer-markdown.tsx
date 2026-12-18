import { useMemo } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Streamdown, defaultComponents, defaultRemarkPlugins, type Components } from "streamdown";
import { setHoveredCitation } from "@/features/chat/hooks/use-hovered-citation";
import { CITATION_HREF_PREFIX, remarkCitations } from "@/features/chat/markdown/remark-citations";
import type { RetrievedChunk } from "@/features/rag/types";

const remarkPlugins = [...Object.values(defaultRemarkPlugins), remarkCitations];
const DefaultLink = defaultComponents.a;

type AnswerMarkdownProps = {
  text: string;
  /** Sources of this answer, in citation order ([1] = chunks[0]). */
  chunks: RetrievedChunk[];
  streaming: boolean;
  onCite: (n: number) => void;
  /** Lets hovering a chip highlight its source card. */
  messageId?: string;
};

export function AnswerMarkdown({
  text,
  chunks,
  streaming,
  onCite,
  messageId,
}: AnswerMarkdownProps) {
  const t = useTranslations("chat");
  const f = useFormatter();
  const components = useMemo<Components>(
    () => ({
      // No remote images: a document or the model could use one to leak data with zero clicks.
      img: ({ alt }) =>
        alt ? <span className="text-muted-foreground">[{t("image", { alt })}]</span> : null,
      mark: ({ children }) => (
        <mark className="rounded-sm bg-highlight [box-decoration-break:clone] px-0.5 text-foreground">
          {children}
        </mark>
      ),
      a: (props) => {
        const { href, children } = props;
        if (!href?.startsWith(CITATION_HREF_PREFIX)) return <DefaultLink {...props} />;
        const n = Number(href.slice(CITATION_HREF_PREFIX.length));
        const chunk = chunks[n - 1];
        if (!chunk) return <>{children}</>;
        const enter = () => messageId && setHoveredCitation({ messageId, n });
        const leave = () => setHoveredCitation(null);
        const score = f.number(Math.max(0, Math.min(1, chunk.score)), { style: "percent" });
        return (
          <span className="group/cite relative inline-block">
            <button
              type="button"
              onClick={(e) => {
                // The message wrapper also selects on click and would clear the pinned citation.
                e.stopPropagation();
                onCite(n);
              }}
              onPointerEnter={enter}
              onPointerLeave={leave}
              onFocus={enter}
              onBlur={leave}
              aria-label={t("citation", { n, name: chunk.documentName })}
              className="relative mr-0.5 ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-highlight px-1 align-[0.1em] text-[0.7rem] leading-none font-bold text-primary transition-colors duration-150 outline-none before:absolute before:-inset-3 before:content-[''] not-pointer-coarse:before:hidden hover:bg-primary hover:text-primary-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {n}
            </button>
            <span
              role="tooltip"
              className="pointer-events-none invisible absolute top-full left-0 z-30 mt-2 w-72 max-w-[75vw] rounded-xl border bg-popover p-3 text-left text-[0.8125rem] leading-snug font-normal whitespace-normal text-popover-foreground opacity-0 shadow-float transition-opacity duration-150 not-pointer-fine:hidden group-focus-within/cite:visible group-focus-within/cite:opacity-100 group-hover/cite:visible group-hover/cite:opacity-100"
            >
              <span className="mb-1.5 flex items-center gap-2 font-semibold">
                <span className="truncate">{chunk.documentName}</span>
                <span className="ml-auto text-xs tabular-nums">{score}</span>
              </span>
              <span className="line-clamp-4 text-muted-foreground">{chunk.content}</span>
            </span>
          </span>
        );
      },
    }),
    [chunks, onCite, messageId, t, f],
  );

  return (
    <Streamdown
      className="text-base leading-7"
      remarkPlugins={remarkPlugins}
      components={components}
      skipHtml
      allowedTags={{ mark: [] }}
      isAnimating={streaming}
      caret="block"
    >
      {text}
    </Streamdown>
  );
}
