/* Compliance brief: the calendar in one or two printed pages. It takes the
   calendar's own lists, so the two can never disagree, and only shortens the
   words. Pure functions, like the engine. */
import { alsoFor, formatDate, shownBecauseUnsure, type DatedEntry, type FirmAnswers } from "./engine";
import { planSteps, type PlannedStep } from "./plan";
import { SOURCES, type SourceId } from "./sources";
import type { CalendarItem, ISODate, WorkingCalendar } from "./types";
import { DEMO_DATA, isDemoData, markedTitle, wasApproved } from "@/lib/rule-watch/demo-data";
import { aimFor, buildView, coversText, inForceText, rowLabel, whenText, withinText, type Row } from "./view";

/** Sources by their number in the list at the end. The main one comes with its
    paragraphs. The others are quoted in full on the calendar. */
export interface Cited {
  main: { n: number; paragraphs: string[] } | null;
  also: number[];
}

export interface BriefRow {
  key: string;
  kind: "Overdue" | Row["kind"];
  date: ISODate;
  title: string;
  notes: string[];
  steps: string[];
  cited: Cited;
}

export interface BriefChange {
  date: ISODate;
  title: string;
  /** "in 98 days" */
  when: string;
  duties: string[];
  cited: Cited;
}

export interface BriefDecision {
  number: number;
  question: string;
  choice: string;
  cited: Cited;
}

/** Approved on the New Rules page, and without a date that puts it in a list above. */
export interface BriefApproved { key: string; title: string; notes: string[]; cited: Cited }

export interface BriefData {
  windowEnd: ISODate;
  overdue: BriefRow[];
  rows: BriefRow[];
  changes: BriefChange[];
  approved: BriefApproved[];
  /** duties SEBI has announced without the details */
  waiting: string[];
  decisions: BriefDecision[];
  otherDecisions: number;
  hidden: number;
  sources: { n: number; source: (typeof SOURCES)[SourceId] }[];
}

/** The reader. Steps name anyone else. */
const READER = "Compliance officer";

function sayStep({ step, when, date, passed }: PlannedStep): string {
  const start = passed ? `Start now (planned for ${formatDate(date)})` : `${when === "Finish by" ? "By" : when} ${formatDate(date)}`;
  return `${start}: ${step.action}${step.suggestedRole === READER ? "" : ` (${step.suggestedRole})`}`;
}

/** "2, 4 and 8 February 2027", or each date in full if the months differ */
function sayDates(dates: readonly ISODate[]): string {
  const said = dates.map(formatDate);
  const month = (s: string) => s.slice(s.indexOf(" "));
  const short = said.map((s, i) => (i < said.length - 1 && month(s) === month(said.at(-1)!) ? s.slice(0, s.indexOf(" ")) : s));
  return new Intl.ListFormat("en-GB").format(short);
}

const tidy = (notes: readonly (string | null | undefined | false)[]) => notes.filter((n): n is string => !!n).map((n) => n.replace(/\.$/, ""));

export function buildBrief(items: readonly CalendarItem[], answers: FirmAnswers, today: ISODate, cal: WorkingCalendar | null, done?: ReadonlySet<string>): BriefData {
  const view = buildView(items, answers, today, cal, done);

  /* sources are numbered in the order they are first named */
  const order: SourceId[] = [];
  const cite = (sources: readonly { doc: SourceId; paragraph: string }[], withMain = true): Cited => {
    for (const { doc } of sources) if (!order.includes(doc)) order.push(doc);
    const number = (doc: SourceId) => order.indexOf(doc) + 1;
    const [first] = sources;
    const main = withMain ? { n: number(first.doc), paragraphs: sources.filter((s) => s.doc === first.doc).map((s) => s.paragraph) } : null;
    return { main, also: [...new Set(sources.map((s) => number(s.doc)))].filter((n) => n !== main?.n) };
  };

  const notesOf = (item: CalendarItem, entry: DatedEntry | null): string[] => {
    const label = rowLabel(item, entry, answers);
    const other = entry?.other;
    return tidy([
      isDemoData(item) && DEMO_DATA,
      item.onlyIf,
      entry?.holidays && `Without the stock exchange holidays: ${formatDate(entry.holidays.due)}`,
      label && (other ? `${label}. ${other.due ? `The other reading gives ${formatDate(other.due)}` : other.text}` : label),
      shownBecauseUnsure(item, answers) ? `May not apply to you. Applies to: ${item.appliesTo.who}` : null,
      alsoFor(item, answers)?.text,
    ]);
  };

  const overdueRow = (entry: DatedEntry): BriefRow => ({
    key: entry.key, kind: "Overdue", date: entry.due, title: entry.item.title,
    notes: tidy([coversText(entry), ...notesOf(entry.item, entry)]),
    steps: [], cited: cite(entry.item.sources),
  });

  /* a monthly duty comes back in the list: its steps are written out once */
  const written = new Map<string, ISODate>();
  const stepsOf = (item: CalendarItem, due: ISODate, steps: PlannedStep[]): string[] => {
    const before = written.get(item.id);
    if (before && steps.length && !steps.some((s) => s.passed)) return [`Same steps as for ${formatDate(before)}, by ${sayDates(steps.map((s) => s.date))}`];
    written.set(item.id, due);
    return steps.map(sayStep);
  };

  const windowRow = (r: Row): BriefRow => {
    if (r.kind === "Rule starts") {
      return { key: r.key, kind: r.kind, date: r.date, title: r.change.title, notes: ["See the rule changes below"], steps: [], cited: cite(r.change.items.flatMap((i) => i.sources), false) };
    }
    const item = r.kind === "Deadline" ? r.entry.item : r.item;
    const { entry } = r;
    const steps = r.kind === "Prepare" ? r.steps : [...planSteps(item, { deadline: aimFor(r.entry) }, today, cal).values()];
    const target = r.kind !== "Prepare" ? null : entry ? `Due ${formatDate(entry.due)}` : `The rule starts on ${formatDate(item.startsOn!)}`;
    const aim = r.kind === "Deadline" && r.entry.suggested && r.entry.suggested >= today ? `Not a working day. Aim for ${formatDate(r.entry.suggested)}` : null;
    return {
      key: r.key, kind: r.kind, date: r.date, title: item.title,
      notes: tidy([entry && coversText(entry), target, aim, ...notesOf(item, entry)]),
      steps: r.kind === "Deadline" ? stepsOf(item, r.date, steps) : steps.map(sayStep), cited: cite(item.sources),
    };
  };

  const overdue = [...view.overdue, ...view.overdueOlder].map(overdueRow);
  const rows = view.windowRows.map(windowRow);
  const changes = view.bigChanges.filter((c) => c.date >= today && c.items.length).map((c) => ({
    date: c.date, title: c.title, when: whenText(today, c.date), duties: c.items.map(markedTitle), cited: cite(c.items.flatMap((i) => i.sources), false),
  }));
  const listed = new Set([
    ...[...view.overdue, ...view.overdueOlder].map((e) => e.item.id),
    ...view.windowRows.flatMap((r) => (r.kind === "Rule starts" ? [] : [r.kind === "Deadline" ? r.entry.item.id : r.item.id])),
    ...view.bigChanges.filter((c) => c.date >= today).flatMap((c) => c.items.map((i) => i.id)),
    ...view.hidden.map((i) => i.id),
  ]);
  const approved = items.filter((i) => wasApproved(i) && !listed.has(i.id)).map((i) => ({
    key: i.id, title: i.title, notes: tidy([isDemoData(i) && DEMO_DATA, withinText(i), inForceText(i)]), cited: cite(i.sources),
  }));
  const decisions = view.decisions.map(({ question: q }) => ({ number: q.number, question: q.question, choice: q.choice, cited: cite(q.sources) }));

  return {
    windowEnd: view.windowEnd, overdue, rows, changes, approved,
    waiting: view.waiting.map((w) => markedTitle(w.item)),
    decisions, otherDecisions: view.decisionsLater.length, hidden: view.hidden.length,
    sources: order.map((id, i) => ({ n: i + 1, source: SOURCES[id] })),
  };
}
