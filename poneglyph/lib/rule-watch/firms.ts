/* New rules: whom a duty binds. The PMS always counts. An AIF counts when the
   firm says on the calendar that it runs one. */
import type { AifKind } from "@/lib/compliance-calendar/firm-questions";

export type Firm = "pms" | AifKind;

/** The names are what the AI is asked for, and what the page shows. */
export const FIRMS: readonly { id: Firm; name: string }[] = [
  { id: "pms", name: "PMS" },
  { id: "aif-1", name: "Category I AIF" },
  { id: "aif-2", name: "Category II AIF" },
  { id: "aif-3", name: "Category III AIF" },
  { id: "aif-angel", name: "Angel Fund" },
];
export const AIF_KINDS = FIRMS.map((f) => f.id).filter((f): f is AifKind => f !== "pms");

type Binds = { firms?: readonly Firm[] };
/** Drafts from before AIFs were added name no firm. They were written for a PMS. */
export const firmsOf = (d: Binds): readonly Firm[] => (d.firms?.length ? d.firms : ["pms"]);
export const kindsOf = (d: Binds): AifKind[] => AIF_KINDS.filter((k) => firmsOf(d).includes(k));
export const forPms = (d: Binds): boolean => firmsOf(d).includes("pms");

export function sayFirms(d: Binds): string {
  const kinds = kindsOf(d);
  const names = kinds.length === AIF_KINDS.length ? ["every AIF"] : FIRMS.filter((f) => kinds.some((k) => k === f.id)).map((f) => f.name);
  return [...(forPms(d) ? ["PMS"] : []), ...names].join(", ");
}

/** Names or ids, from the AI or from the page. Anything else is left out. */
export const readFirms = (raw: unknown): Firm[] => (Array.isArray(raw) ? FIRMS.filter((f) => raw.includes(f.id) || raw.includes(f.name)).map((f) => f.id) : []);
