/* New rules: the older paragraphs that a document changes. Pure functions.
   "Paragraph 84 of the KYC Master Circular shall be replaced" says little
   without paragraph 84, so the AI gets that text too. */
import type { SourceId } from "@/lib/compliance-calendar/sources";

/** A document that we hold, as far as it matters here. */
export interface OlderDoc { id: string; title: string; number: string | null }

/** One paragraph of an older document, as it read before. */
export interface OlderText { title: string; source: SourceId | null; paragraph: string; text: string }

const lettersOf = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
const wordsOf = (s: string) => s.toLowerCase().replace(/securities and exchange board of india/g, "sebi").replace(/[^a-z0-9]+/g, " ").trim();
const SHORTEST_NAME = 10;

/** Which of these documents does the text name? By number, or by the name of the regulations. */
export function namedIn<T extends OlderDoc>(text: string, docs: readonly T[]): T[] {
  const [letters, words] = [lettersOf(text), ` ${wordsOf(text)} `];
  return docs.filter((d) => {
    if (d.number && lettersOf(d.number).length >= SHORTEST_NAME && letters.includes(lettersOf(d.number))) return true;
    const rules = d.title.match(/^.*?\bRegulations,? \d{4}/)?.[0];
    return !!rules && !/amendment/i.test(rules) && words.includes(` ${wordsOf(rules)} `);
  });
}

const ONE = String.raw`\d+(?:\.\d+)*[A-Z]{0,2}`;
/* a footnote number can stick to the word: "paragraph5 6" */
const MENTION = new RegExp(String.raw`\b(?:para(?:graph)?s?|regulations?|clauses?)\d?\s+(${ONE}(?:\s*(?:,|/|&|and|to)\s*${ONE})*)(?![\d.]*\d|[A-Z]\b)(?!\s*(?:above|below|of this circular))`, "gi");

/** The paragraph numbers that the text speaks of, without years. */
export function mentions(text: string): string[] {
  const all = [...text.replace(/\s+/g, " ").matchAll(MENTION)].flatMap(([, list]) => list.match(new RegExp(ONE, "g")) ?? []);
  return [...new Set(all)].filter((n) => !/^(?:19|20)\d\d$/.test(n));
}

const LONGEST = 6000;
const SHORTEST_TEXT = 60;
const MOST_WITH_ONE_NUMBER = 3;
/* at the start of a line, or behind a heading on the same line: "Requirement of PAN 7. In order" */
const START = (n: string) => {
  const number = n.replaceAll(".", "\\.");
  return new RegExp(String.raw`(?:^|\n)[ \t]*${number}[.)]?[ \t\n]+(?=\S)|(?<!\b(?:para|paragraph|paras|paragraphs|regulation|regulations|clause|section|rule|circular|no|and|or|to)\.?)[ \t]${number}\.[ \t]+(?=[A-Z])`, "gi");
};

/** The text of one numbered paragraph. Annexures number again from 1, so there can be more than one.
    A line of the table of contents is too short to count. */
export function paragraphsOf(text: string, n: string): string[] {
  const parts = n.match(/^((?:\d+\.)*)(\d+)$/);
  if (!parts) return [];
  /* the next number can be lost in the PDF, so the two after it end the paragraph as well */
  const next = [...[1, 2, 3].map((k) => START(`${parts[1]}${Number(parts[2]) + k}`)), START(`${n}[A-Z]`)];
  const found = [...text.matchAll(START(n))].map((m) => {
    const rest = text.slice(m.index, m.index + LONGEST);
    const ends = next.flatMap((r) => { r.lastIndex = m[0].length; const e = r.exec(rest); return e ? [e.index] : []; });
    return rest.slice(0, ends.length ? Math.min(...ends) : LONGEST / 3).trim();
  });
  return found.filter((t) => t.length >= SHORTEST_TEXT).slice(0, MOST_WITH_ONE_NUMBER);
}

/** The older paragraphs that the text speaks of. For a new paragraph 104A it is the one it stands after, 104. */
export function olderParagraphs(text: string, docs: readonly { title: string; source: SourceId | null; text: string }[], most: number): OlderText[] {
  const wanted = [...new Set(mentions(text).map((n) => n.replace(/[A-Z]+$/, "")))];
  let left = most;
  return docs.flatMap((d) => wanted.flatMap((paragraph) => paragraphsOf(d.text, paragraph).flatMap((found): OlderText[] => {
    if (found.length > left) return [];
    left -= found.length;
    return [{ title: d.title, source: d.source, paragraph, text: found }];
  })));
}
