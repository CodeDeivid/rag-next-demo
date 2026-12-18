import { useCallback, useEffect, useState } from "react";
import type { ConversationSummary, RagUIMessage } from "@/features/rag/types";

const TITLE_MAX = 80;

/** The session's saved conversations. Failures are silent: history is a convenience, chat works without it. */
export function useConversations() {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  // Taken after each fetch (not during render) so day grouping is never frozen into the prerender.
  const [now, setNow] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/conversations");
      if (!res.ok) return;
      const body = (await res.json()) as { conversations: ConversationSummary[] };
      setConversations(body.conversations);
      setNow(Date.now());
    } catch {
      // keep the list we have
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const save = useCallback(
    async (id: string, title: string, messages: RagUIMessage[]) => {
      try {
        const res = await fetch(`/api/conversations/${id}`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ title: title.slice(0, TITLE_MAX), messages }),
        });
        if (res.ok) await refresh();
      } catch {
        // not saved; the next answer tries again
      }
    },
    [refresh],
  );

  const load = useCallback(async (id: string): Promise<RagUIMessage[] | null> => {
    try {
      const res = await fetch(`/api/conversations/${id}`);
      if (!res.ok) return null;
      return ((await res.json()) as { messages: RagUIMessage[] }).messages;
    } catch {
      return null;
    }
  }, []);

  const remove = useCallback(
    async (id: string) => {
      setConversations((list) => list.filter((c) => c.id !== id));
      await fetch(`/api/conversations/${id}`, { method: "DELETE" }).catch(() => {});
      await refresh();
    },
    [refresh],
  );

  return { conversations, now, save, load, remove };
}
