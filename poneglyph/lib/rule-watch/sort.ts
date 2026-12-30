/* New rules: is a document about portfolio managers, or about AIFs? No AI. The
   words it looks for are in helper/settings.json, and the reason always says
   what was found. What it cannot decide goes to the officer. */
import type { Sorted } from "./types";

export interface SortSettings {
  /** words that mean portfolio managers */
  pms: readonly string[];
  /** words that mean alternative investment funds */
  aif: readonly string[];
  /** words that mean every firm SEBI has registered */
  everyone: readonly string[];
  /** parts of SEBI's site that never hold rules. The first match counts */
  neverRules: readonly { path: string; what: string; read: boolean }[];
}

export interface ToSort {
  title: string;
  url: string;
  /** null when the file was not read, or has no text */
  text: string | null;
}

export interface Verdict { as: Sorted; why: string }

const has = (text: string, words: readonly string[]): string | null => {
  const flat = text.toLowerCase().replace(/\s+/g, " ");
  return words.find((w) => flat.includes(w.toLowerCase())) ?? null;
};

/** Said when a document names AIFs and not portfolio managers. */
const ONLY_AIF = "It matters only if you run an AIF.";

const kindOf = (url: string, s: SortSettings) => s.neverRules.find((n) => new URL(url).pathname.startsWith(n.path)) ?? null;

/** False when the address alone settles it. */
export const mustRead = (url: string, s: SortSettings): boolean => kindOf(url, s)?.read ?? true;

const NONE = "It names neither portfolio managers, nor AIFs, nor intermediaries in general.";
const FURTHEST = 4000;

/** The people a circular is addressed to: the words between "To" and the greeting.
    A PDF tool can put them all on one line, and some circulars leave out "To". */
export function addressees(text: string): string | null {
  const m = text.slice(0, FURTHEST).match(/(?:(?:^|\n)\s*T[Oo]\s|\bT[Oo]\s*[,:]\s|\bT[Oo]\s*\n|(?:^|\n)\s*(?=All\s))([\s\S]{3,1500}?)\s(?:Dear\b|Sirs?\b|SIR\b|Madam\b|Respected\b|Subject\b|SUBJECT\b|Sub\s*[:.-])/);
  return m ? m[1].replace(/\s+/g, " ").trim() : null;
}

/** The sentence around the first of these words. */
function around(text: string, word: string): string {
  const flat = text.replace(/\s+/g, " ");
  const at = flat.toLowerCase().indexOf(word.toLowerCase());
  return flat.slice(Math.max(0, at - 70), at + word.length + 70).trim();
}

const cut = (s: string, n = 220) => (s.length > n ? `${s.slice(0, n).trimEnd()}...` : s);

/** `shared`: names of rules for all firms that we already hold, such as "(Intermediaries)". */
export function sortDocument({ title, url, text }: ToSort, s: SortSettings, shared: readonly string[]): Verdict {
  const never = kindOf(url, s);
  const [inTitle, aifTitle] = [has(title, s.pms), has(title, s.aif)];
  if (never && !never.read) return { as: "Not relevant", why: never.what };
  if (never) {
    const all = `${title}. ${text ?? ""}`;
    const named = has(all, s.pms) ?? has(all, s.everyone) ?? has(all, shared) ?? has(all, s.aif);
    if (named) return { as: "Unsure", why: `${never.what} But it names "${named}", so a rule may follow: "${cut(around(all, named))}"` };
    return text ? { as: "Not relevant", why: `${never.what} ${NONE}` } : { as: "Unsure", why: `${never.what} Its text could not be read, so we cannot tell whom it names.` };
  }
  if (inTitle) return { as: "Relevant", why: `The title names "${inTitle}".` };
  const rule = shared.find((n) => title.toLowerCase().includes(n.toLowerCase()));
  if (rule) return { as: "Relevant", why: `It changes the ${rule.replace(/^[({]|[)}]$/g, "")} rules, which already apply to portfolio managers.` };
  if (aifTitle) return { as: "Relevant", why: `The title names "${aifTitle}". ${ONLY_AIF}` };
  if (!text) return { as: "Unsure", why: "The title does not say whom it is for, and the text could not be read." };

  const to = addressees(text);
  if (to) {
    const named = has(to, s.pms) ?? has(to, s.everyone);
    if (named) return { as: "Relevant", why: `It is addressed to "${cut(to)}".` };
    if (has(to, s.aif)) return { as: "Relevant", why: `It is addressed to "${cut(to)}". ${ONLY_AIF}` };
  }
  const inside = has(text, s.pms) ?? has(text, s.aif);
  if (inside) return { as: "Unsure", why: `${to ? `It is addressed to "${cut(to)}"` : "It does not say whom it is addressed to"}, but it names "${inside}": "${cut(around(text, inside))}"` };
  if (to) return { as: "Not relevant", why: `It is addressed to "${cut(to)}". It names neither portfolio managers nor AIFs.` };
  const general = has(text, s.everyone);
  if (general) return { as: "Unsure", why: `It does not say whom it is addressed to, but it names "${general}": "${cut(around(text, general))}"` };
  return new URL(url).pathname.includes("circulars/") ? { as: "Unsure", why: `We could not find whom it is addressed to. ${NONE}` } : { as: "Not relevant", why: NONE };
}
