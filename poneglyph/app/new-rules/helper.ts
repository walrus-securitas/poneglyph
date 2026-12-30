"use client";

/* The page's line to the local helper. The address is set only by
   helper/start.mjs, so the built website has none and asks nothing. */
import { useCallback, useEffect, useState } from "react";
import type { Action, HelperView } from "@/lib/rule-watch/types";

export const HELPER = process.env.NEXT_PUBLIC_RULES_HELPER ?? null;
const EVERY_MS = 4000;

export type Answer<T = HelperView> = { view: T } | { error: string };

export async function call<T = HelperView>(path: string, body?: unknown): Promise<Answer<T>> {
  try {
    const r = await fetch(`${HELPER}${path}`, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const json = await r.json();
    return r.ok ? { view: json as T } : { error: String(json.error) };
  } catch {
    return { error: "The helper does not answer. Look at the window where you started it." };
  }
}

export function useHelper() {
  const [view, setView] = useState<HelperView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const take = useCallback((a: Answer) => {
    if ("view" in a) { setView(a.view); setError(null); } else setError(a.error);
  }, []);

  useEffect(() => {
    if (!HELPER) return;
    let on = true;
    const ask = () => call("/state").then((a) => { if (on) take(a); });
    void ask();
    const timer = setInterval(ask, EVERY_MS);
    return () => { on = false; clearInterval(timer); };
  }, [take]);

  /** Null when it worked. Otherwise the reason, to show beside the button. */
  const act = useCallback(async (a: Action): Promise<string | null> => {
    const answer = await call("/act", a);
    if ("error" in answer) {
      const now = await call("/state");
      if ("view" in now) setView(now.view);
      return answer.error;
    }
    setView(answer.view);
    return null;
  }, []);
  const check = useCallback(async () => take(await call("/check", {})), [take]);
  const replay = useCallback(async (recorded: boolean) => take(await call("/replay", { recorded })), [take]);
  return { view, error, act, check, replay };
}
