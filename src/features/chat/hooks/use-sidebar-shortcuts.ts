import { useEffect, useRef, type RefObject } from "react";
import { useIsMac } from "@/features/chat/hooks/use-chat-shortcuts";

type SidebarShortcuts = {
  searchRef: RefObject<HTMLInputElement | null>;
  onNew: () => void;
  onDocuments: () => void;
  onQuality: () => void;
};

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** Ctrl/⌘+K focuses the conversation search; outside text fields, C starts a new conversation,
 *  G then D jumps to the documents and G then Q opens the quality page. */
export function useSidebarShortcuts({
  searchRef,
  onNew,
  onDocuments,
  onQuality,
}: SidebarShortcuts) {
  const isMac = useIsMac();
  const chord = useRef(0); // time of the last "g"

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing) return;
      const primary = isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
      if (primary && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (e.altKey || e.shiftKey || e.ctrlKey || e.metaKey || isTyping(e.target)) return;
      const key = e.key.toLowerCase();
      if (key === "g") {
        chord.current = Date.now();
      } else if (key === "c") {
        e.preventDefault();
        onNew();
      } else if ((key === "d" || key === "q") && Date.now() - chord.current < 1200) {
        e.preventDefault();
        chord.current = 0;
        (key === "d" ? onDocuments : onQuality)();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchRef, onNew, onDocuments, onQuality, isMac]);
}
