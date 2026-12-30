import { useSyncExternalStore } from "react";
import type { FirmAnswers } from "@/lib/compliance-calendar/engine";

/* The answers about the firm, shared by the calendar and the brief. They stay
   in memory only: closing or reloading the page loses them. */
const NONE: FirmAnswers = {};
let answers = NONE;
const listeners = new Set<() => void>();
const listen = (f: () => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

export function setAnswer(question: string, value: string) {
  answers = { ...answers, [question]: value };
  listeners.forEach((f) => f());
}

export const useAnswers = () => useSyncExternalStore(listen, () => answers, () => NONE);
