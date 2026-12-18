import { useCallback, useEffect, useState } from "react";

export type Usage = { used: number; limit: number; resetsAt: number };

/** Daily question budget of this address; reload after each answer. */
export function useUsage(refreshKey: unknown) {
  const [usage, setUsage] = useState<Usage | null>(null);
  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/usage");
      if (res.ok) setUsage((await res.json()) as Usage);
    } catch {
      /* the counter is decoration: stay hidden when it cannot load */
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch result, not a sync update
    void load();
  }, [load, refreshKey]);
  return usage;
}
