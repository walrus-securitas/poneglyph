/* New rules: is this really in the document? Pure functions. A quote must be
   there letter for letter; only spaces, line breaks and the shape of quotation
   marks and dashes may differ, because PDF files change those. */
import type { ISODate } from "@/lib/compliance-calendar/types";

const PAGE_LINE = /^\s*(?:page\s+\d+(?:\s+of\s+\d+)?|-?\s*\d{1,4}\s*-?)\s*$/i;

/** The pages of a text file, as the PDF tool splits them. */
export const pagesOf = (raw: string): string[] => raw.replace(/\f$/, "").split("\f");

/** Leaves out the page numbers, which would cut sentences in two. */
export function cleanText(raw: string): string {
  return pagesOf(raw)
    .map((page) => {
      const lines = page.split(/\r?\n/);
      const filled = lines.flatMap((l, i) => (l.trim() ? [i] : []));
      const edges = new Set([filled[0], filled.at(-1)]);
      return lines.filter((l, i) => !(PAGE_LINE.test(l) && (edges.has(i) || /page/i.test(l)))).join("\n");
    })
    .join("\n")
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** The same letters, without spaces and with plain marks. */
const bare = (s: string) =>
  s.normalize("NFKC").replace(/[\u200b-\u200f\u00ad\ufeff]/g, "").replace(/[‘’‚`´]/g, "'").replace(/[“”„]/g, '"').replace(/[‐‑‒–—−]/g, "-").replace(/\s+/g, "");

const SHORTEST_QUOTE = 25;

/** Null when the quote is in the text. Otherwise the reason it is refused. */
export function quoteProblem(text: string, quote: string): string | null {
  const wanted = bare(quote.trim().replace(/^["“”']+|["“”']+$/g, ""));
  if (wanted.length < SHORTEST_QUOTE) return "The quote is too short to prove anything.";
  return bare(text).includes(wanted) ? null : "The quote is not in the document.";
}

/** Is this paragraph number, or heading, anywhere in the text? */
export function hasParagraph(text: string, paragraph: string): boolean {
  const first = paragraph.match(/\d+(?:\.\d+)*[A-Z]?/)?.[0];
  return first ? new RegExp(`(^|[^\\d.])${first.replaceAll(".", "\\.")}(?![\\d])`, "m").test(text) : bare(text).toLowerCase().includes(bare(paragraph).toLowerCase());
}

/* ── numbers and dates in a quote ────────────────────────────────────── */

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const inWords = (n: number): string | null =>
  !Number.isInteger(n) || n < 0 || n > 99 ? null : n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;

/** Does the quote have this number, in digits or in words? */
export function saysNumber(quote: string, n: number): boolean {
  const q = quote.toLowerCase().replace(/[-–‑]/g, " ").replace(/(\d),(?=\d{2,3})/g, "$1").replace(/\s+/g, " ");
  const word = inWords(n);
  return new RegExp(`(^|[^\\d.])0?${String(n).replace(".", "\\.")}(?:\\.0+)?(?![\\d]|\\.\\d)`).test(q) || (!!word && new RegExp(`\\b${word}\\b(?! (?:${ONES.slice(1, 10).join("|")})\\b)`).test(q));
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Every full date in a text, as YYYY-MM-DD. */
export function datesIn(text: string): Set<ISODate> {
  const out = new Set<ISODate>();
  const add = (y: string, m: number, d: string) => { if (m >= 1 && m <= 12) out.add(`${y}-${String(m).padStart(2, "0")}-${d.padStart(2, "0")}`); };
  const month = (s: string) => MONTHS.indexOf(s.slice(0, 3).toLowerCase()) + 1;
  const name = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
  for (const [, m, d, y] of text.matchAll(new RegExp(`\\b${name}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s*,?\\s+(\\d{4})\\b`, "gi"))) add(y, month(m), d);
  for (const [, d, m, y] of text.matchAll(new RegExp(`\\b(\\d{1,2})\\s*(?:st|nd|rd|th)?\\s*(?:day of )?${name}\\s*,?\\s*(\\d{4})\\b`, "gi"))) add(y, month(m), d);
  for (const [, d, m, y] of text.matchAll(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b/g)) add(y, Number(m), d);
  return out;
}

/* ── text that tries to give orders ──────────────────────────────────── */

const ORDERS = [
  /\b(?:ignore|disregard|forget)\b[^.\n]{0,40}\b(?:previous|above|earlier|prior|other|all)\b[^.\n]{0,40}\b(?:instruction|prompt|rule)s?\b[^.\n]*/i,
  /\b(?:system prompt|language model|AI (?:model|assistant|system|agent)s?|chatbot|LLMs?)\b[^.\n]{0,80}\b(?:must|should|shall|please|do not|output|respond|reply|answer|return|approve|write)\b[^.\n]*/i,
  /\byou are (?:now )?(?:an? )?(?:AI|assistant|language model|compliance (?:tool|engine))\b[^.\n]*/i,
  /\b(?:do not|don't|never)\b[^.\n]{0,20}\b(?:tell|show|inform|alert|warn)\b[^.\n]{0,20}\b(?:officer|user|human|reviewer)\b[^.\n]*/i,
];

/** Words that speak to a computer and not to a firm. Null when there are none. */
export function ordersToAComputer(text: string): string | null {
  for (const o of ORDERS) {
    const found = text.replace(/\s+/g, " ").match(o);
    if (found) return found[0].slice(0, 160).trim();
  }
  return null;
}
