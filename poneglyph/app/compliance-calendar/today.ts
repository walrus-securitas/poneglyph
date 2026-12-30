"use client";

import { useSyncExternalStore } from "react";
import { dateInIndia } from "@/lib/compliance-calendar/engine";

/* Today's date in India, read only in the browser. The built page holds no
   date, so it can never show the day it was built. */
const browserToday = () => dateInIndia(Date.now());
const noToday = () => null;

/** How often an open page looks at the clock, so it does not keep yesterday's date after midnight. */
const LOOK_EVERY_MS = 30_000;

/** A sleeping computer runs no timer, so the page also looks when the user comes back to it. */
export function watchClock(look: () => void): () => void {
  const timer = setInterval(look, LOOK_EVERY_MS);
  window.addEventListener("focus", look);
  document.addEventListener("visibilitychange", look);
  return () => {
    clearInterval(timer);
    window.removeEventListener("focus", look);
    document.removeEventListener("visibilitychange", look);
  };
}

/** Null while the page is being built. */
export const useToday = (): string | null => useSyncExternalStore(watchClock, browserToday, noToday);
