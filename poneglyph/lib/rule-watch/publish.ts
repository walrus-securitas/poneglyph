/* New rules: turns approved drafts into the calendar's own data. Pure functions,
   and no import from the calendar's data, because that data takes these in. */
import { addCalendarDays } from "@/lib/compliance-calendar/dates";
import type { DocRecord } from "@/lib/compliance-calendar/documents";
import type { SourceDoc, SourceId } from "@/lib/compliance-calendar/sources";
import { finishDays, type AlsoFor, type AppliesTo, type Fact, type ISODate, type Period, type RawItem, type SourceRef, type Step, type Timing } from "@/lib/compliance-calendar/types";
import { APPROVED_STATUS } from "./demo-data";
import { AIF_KINDS, forPms, kindsOf, sayFirms } from "./firms";
import type { ApprovedDocument, ApprovedProposal, Deadline, DutyDraft, WatchItem } from "./types";

/** A duty that ends, and nothing takes its place. */
export interface Ended { id: string; endsOn: ISODate; source: SourceRef & { quote: string } }

/** For Rule Lab: the duty that a new one replaces or ends, and the number it changes. */
export interface ApprovedLink {
  /** null when the duty simply ends */
  item: string | null;
  replaces: string | null;
  startsOn: ISODate;
  limit: { fact: string; newFact: string } | null;
}

export interface CalendarAdditions {
  sources: Record<string, SourceDoc>;
  facts: Record<string, Fact>;
  items: RawItem[];
  documents: (Omit<DocRecord, "title" | "number" | "date" | "link"> & { source: SourceId })[];
  ended: Ended[];
  links: ApprovedLink[];
}

export const sayDate = (d: ISODate) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

/** What SEBI calls it, read from its address, and its group on Documents Covered. */
const KINDS: readonly [string, string, DocRecord["group"]][] = [
  ["/master-circulars/", "master circular", 3],
  ["/circulars/", "circular", 3],
  ["/regulations/", "regulations", 2],
  ["/advisory-guidance/", "advisory", 3],
  ["/informal-guidance/", "informal guidance", 8],
];
/** The group of Documents Covered with SEBI's rules for AIFs. */
const AIF_GROUP: DocRecord["group"] = 15;
const kindOf = (url: string) => KINDS.find(([path]) => url.includes(path)) ?? (["", "document", 3] as const);

const short = (id: string) => id.replace(/^sebi-/, "");
export const sourceIdOf = (doc: { id: string }) => `NEW-${short(doc.id)}` as SourceId;
export const itemIdOf = (doc: { id: string }, p: { id: string }) => `new-${short(doc.id)}-${p.id}`;

/** The whole duty. Every sentence of it has its own quote. */
export const wholeDuty = (d: Pick<DutyDraft, "duty" | "more">): string => [d.duty, ...d.more.map((r) => r.says)].join(" ");
export const quotesOf = (d: Pick<DutyDraft, "quote" | "more" | "deadlineQuote">): string => [d.quote, ...d.more.map((r) => r.quote), d.deadlineQuote ?? ""].join(" ");

/* ── one duty ────────────────────────────────────────────────────────── */

function periodOf(d: Deadline, said: string, startsOn: ISODate | null): Period {
  const plain = d.unit === "calendar days" && !/calendar/i.test(said) ? { plainDays: true as const } : {};
  switch (d.kind) {
    case "after-event": return {
      kind: d.kind, event: d.event!, amount: d.amount!, unit: d.unit!, ...plain,
      ...(d.waitWorkingDays ? { waitFirst: { workingDays: d.waitWorkingDays, then: "After that, act by the deadline." } } : {}),
    };
    case "after-date": return { kind: d.kind, from: d.countFrom!, amount: d.amount!, unit: d.unit as "months" };
    case "fixed-date": return { kind: d.kind, date: d.date! };
    case "after-period-end": return { kind: d.kind, every: d.every!, amount: d.amount!, unit: d.unit as "months", ...plain };
    case "day-of-next-month": return { kind: d.kind, day: d.day! };
    case "repeats": return { kind: d.kind, every: d.every!, note: d.note! };
    case "ongoing": return { kind: d.kind, note: startsOn ? `Applies from ${sayDate(startsOn)}. No filing date.` : d.note! };
    case "not-known": return { kind: d.kind, label: "Date not confirmed", note: d.note! };
  }
}

/** A duty of the PMS is always shown, one that only binds AIFs when the firm runs that kind. */
function bindsOf(next: DutyDraft, source: AlsoFor["source"]): { appliesTo: AppliesTo; alsoFor?: AlsoFor } {
  const appliesWhen = kindsOf(next);
  const every = appliesWhen.length === AIF_KINDS.length;
  if (!forPms(next)) return { appliesTo: { who: next.who, decidedBy: { question: "runs-aif", appliesWhen, ...(every ? { sure: true as const } : {}) } } };
  return {
    appliesTo: { who: next.who, decidedBy: null },
    ...(appliesWhen.length ? { alsoFor: { question: "runs-aif", text: every ? "Also binds your AIF, by the same words." : `Also binds an AIF of this kind, by the same words: ${sayFirms({ firms: appliesWhen })}.`, source } } : {}),
  };
}

const NO_DATE: readonly Deadline["kind"][] = ["repeats", "not-known"];
const ONE_TIME: readonly Deadline["kind"][] = ["after-date", "fixed-date"];

function rawItem(doc: ApprovedDocument, p: ApprovedProposal): RawItem {
  const { next } = p;
  const { deadline } = next;
  const once = ONE_TIME.includes(deadline.kind);
  const start = next.startsOn ?? doc.date;
  /* a one-time task can be due before the rest of the rule starts */
  const startsOn = once ? (p.old ? doc.date : null) : start;
  const steps: Step[] = next.steps.map((s, i) => ({
    id: `s${i + 1}`, action: s.action, suggestedRole: s.role, evidence: s.evidence, dependsOn: [], label: s.required ? "Required by SEBI" : "Our suggestion",
  }));
  const dated = !NO_DATE.includes(deadline.kind) && deadline.unit !== "hours";
  const timing: Record<string, Timing> = Object.fromEntries(next.steps.flatMap((s, i) => (dated && s.daysBefore !== null ? [[`s${i + 1}`, finishDays(s.daysBefore)]] : [])));
  const ref = (paragraph: string, quote: string): SourceRef => ({ doc: sourceIdOf(doc), paragraph, quote });
  return {
    id: itemIdOf(doc, p),
    title: next.title,
    type: once ? "Transition deadline" : "New rule",
    duty: wholeDuty(next),
    sources: [
      ref(next.paragraph, next.quote),
      ...next.more.map((r) => ref(r.paragraph, r.quote)),
      ...(next.deadlineQuote ? [ref(`${next.paragraph} (deadline)`, next.deadlineQuote)] : []),
      ...(next.startQuote ? [ref("Start date", next.startQuote)] : []),
      ...(next.older?.source ? [{ doc: next.older.source, paragraph: `${next.older.paragraph} (before the change)`, quote: next.older.quote }] : []),
    ],
    period: periodOf(deadline, quotesOf(next), startsOn),
    startsOn,
    ...bindsOf(next, { doc: sourceIdOf(doc), paragraph: next.paragraph, quote: next.quote }),
    ...(p.old ? { replaces: p.old } : {}),
    ...(next.oldRule && next.newRule ? { change: { oldRule: next.oldRule, newRule: next.newRule } } : {}),
    steps,
    ...(Object.keys(timing).length ? { timing } : {}),
    filing: deadline.kind === "ongoing" ? [{ kind: "none", text: "The draft names nothing to file. Keep the evidence." }] : [{ kind: "not-confirmed", note: "Read the paragraph in the source." }],
    label: "Required by SEBI",
    status: APPROVED_STATUS,
    notes: [
      "Drafted by AI from SEBI's text. The quote was found in the document, and the compliance officer approved it on the New Rules page.",
      ...(p.old ? ['The older version is under "Replaced rules" once this one starts. Parts that did not change have their sources there.'] : []),
      ...p.check.map((c) => `To check: ${c}`),
    ],
  };
}

/* ── every approved document ─────────────────────────────────────────── */

export function toCalendar(docs: readonly ApprovedDocument[]): CalendarAdditions {
  const out: CalendarAdditions = { sources: {}, facts: {}, items: [], documents: [], ended: [], links: [] };
  for (const doc of docs) {
    if (!doc.proposals.length) continue;
    const id = sourceIdOf(doc);
    const [, kind, group] = kindOf(doc.url);
    const pms = doc.proposals.some((p) => forPms(p.next));
    out.sources[id] = {
      id, shortName: `SEBI ${kind} of ${sayDate(doc.date)}`, reference: doc.number, title: doc.title, issuedOn: doc.date,
      effectiveFrom: doc.proposals.map((p) => p.next.startsOn ?? doc.date).sort()[0],
      link: doc.url, checkedOn: doc.readOn, readFrom: "official SEBI site",
    };
    out.documents.push({ id: doc.id, group: pms ? group : AIF_GROUP, source: id, status: "In force", read: "In full", verdict: pms ? "Has PMS duties" : "Has AIF duties", note: "Read by AI and approved, duty by duty, on the New Rules page." });
    for (const p of doc.proposals) {
      const { limit, paragraph, quote, startQuote } = p.next;
      const start = p.next.startsOn ?? doc.date;
      if (p.does === "Ends a duty") {
        out.ended.push({ id: p.old!, endsOn: addCalendarDays(start, -1), source: { doc: id, paragraph, quote } });
        out.links.push({ item: null, replaces: p.old, startsOn: start, limit: null });
        continue;
      }
      const item = rawItem(doc, p);
      out.items.push(item);
      if (item.startsOn && startQuote) out.facts[`${item.id}-start`] = { value: { kind: "date", date: item.startsOn }, title: `New rules start: ${doc.title}`, source: { doc: id, paragraph: "Start date", quote: startQuote } };
      const newFact = `${item.id}-limit`;
      if (limit) out.facts[newFact] = { value: limit.amount <= 100 ? { kind: "percent", percent: limit.amount } : { kind: "money", rupees: limit.amount }, source: { doc: id, paragraph, quote: limit.quote } };
      out.links.push({ item: item.id, replaces: p.old, startsOn: item.startsOn ?? start, limit: limit ? { fact: limit.fact, newFact } : null });
    }
  }
  return out;
}

/* ── from the helper's records to the saved file ─────────────────────── */

/** Every approved draft, and nothing else. */
export function approvedDocuments(items: readonly WatchItem[]): ApprovedDocument[] {
  return items.flatMap((i): ApprovedDocument[] => {
    const proposals = i.proposals.filter((p) => p.state === "Approved");
    if (!proposals.length || !i.file) return [];
    return [{
      id: i.id, title: i.title, url: i.url, date: i.date ?? i.foundAt.slice(0, 10), number: i.number, sha256: i.file.sha256, readOn: i.file.savedAt.slice(0, 10),
      proposals: proposals.map((p) => ({ id: p.id, does: p.does, next: p.next, check: p.check, old: p.old?.id ?? null, approvedOn: p.approvedOn! })),
    }];
  });
}
