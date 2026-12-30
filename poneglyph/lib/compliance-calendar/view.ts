/* Compliance Calendar: sorts the rule list into the sections of the page.
   Pure functions, like the engine. Every item that applies ends up somewhere. */
import { addCalendarDays } from "./dates";
import {
  addMonths,
  alsoFor,
  applies,
  datedEntries,
  datesFor,
  daysBetween,
  exemption,
  formatDate,
  inUse,
  placeOf,
  type DatedEntry,
  type FirmAnswers,
} from "./engine";
import { planSteps, type PlannedStep } from "./plan";
import { sayAmount, unitOf } from "./prepare";
import { OPEN_QUESTIONS, type OpenQuestion } from "./open-questions";
import { SOURCES } from "./sources";
import { EARLIEST_DATE, FAR_MONTHS, LIST_MONTHS, WINDOW_MONTHS } from "./settings";
import type { CalendarItem, ISODate, WorkingCalendar } from "./types";

export interface BigChange {
  date: ISODate;
  title: string;
  daysLeft: number;
  items: CalendarItem[];
}

/** Every day on which new rules start, taken from the items. */
function startDays(items: readonly CalendarItem[]): { date: ISODate; title: string }[] {
  const starting = items.filter((i) => i.startsOn && i.type !== "Regular filing");
  return [...new Set(starting.map((i) => i.startsOn!))].sort().map((date) => {
    const same = starting.filter((i) => i.startsOn === date);
    return { date, title: same.find((i) => i.startTitle)?.startTitle ?? same.map((i) => i.title).join(", ") };
  });
}

export type Row =
  | { kind: "Deadline"; key: string; date: ISODate; entry: DatedEntry }
  | { kind: "Rule starts"; key: string; date: ISODate; change: BigChange }
  /** steps to do now for a deadline or rule start that comes later */
  | { kind: "Prepare"; key: string; date: ISODate; item: CalendarItem; entry: DatedEntry | null; steps: PlannedStep[] };

/** Something the rules leave unclear, and the shown duties it changes. */
export interface Decision {
  question: OpenQuestion;
  items: CalendarItem[];
  /** the next date it affects. A past date is a deadline that may be overdue.
      Null when it matters only after an event, or all the time */
  date: ISODate | null;
}

/** Every duty is counted in exactly one of these, so they add up to the total. */
export interface Counts {
  total: number;
  dated: number;
  events: number;
  noExactDate: number;
  waiting: number;
  replaced: number;
  hidden: number;
}

export interface CalendarView {
  counts: Counts;
  /** the last deadline of each duty, if it went by on or after `lookBack`, newest first */
  overdue: DatedEntry[];
  /** the same, for deadlines before `lookBack` */
  overdueOlder: DatedEntry[];
  lookBack: ISODate;
  /** questions that change something overdue or in the window */
  decisions: Decision[];
  decisionsLater: Decision[];
  nextDeadline: DatedEntry | null;
  /** last day of the window; that day is included */
  windowEnd: ISODate;
  /** everything that needs action in the window */
  windowRows: Row[];
  deadlineCount: number;
  /** how many of those are needed only if there is something to report */
  conditionalCount: number;
  bigChanges: BigChange[];
  months: { label: string; rows: Row[] }[];
  /** after the full list ends */
  later: DatedEntry[];
  events: CalendarItem[];
  noExactDate: CalendarItem[];
  /** rules that a newer one has replaced */
  replaced: CalendarItem[];
  waiting: { item: CalendarItem; entry: DatedEntry | null }[];
  hidden: CalendarItem[];
}

const isOneOff = (i: CalendarItem) => i.period.kind === "after-date" || i.period.kind === "fixed-date";
/* stable: rows with the same date keep the order they came in */
const byDate = (a: Row, b: Row) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

/** The day to aim for: the due date, or the weekday before it. */
export const aimFor = (e: DatedEntry): ISODate => e.suggested ?? e.due;

/** The last deadline of a duty before today. Null while its rule is too new to have had one. */
function lastBefore(item: CalendarItem, today: ISODate, cal: WorkingCalendar | null): DatedEntry | null {
  const start = item.startsOn ?? sourceStart(item) ?? EARLIEST_DATE;
  const from = addMonths(EARLIEST_DATE, -LIST_MONTHS);
  return datesFor(item, from, addCalendarDays(today, -1), cal).filter((e) => e.due >= start).at(-1) ?? null;
}

const itemsOf = (r: Row): CalendarItem[] => (r.kind === "Deadline" ? [r.entry.item] : r.kind === "Prepare" ? [r.item] : r.change.items);

export function buildView(
  all: readonly CalendarItem[],
  answers: FirmAnswers,
  today: ISODate,
  cal: WorkingCalendar | null,
  /** what is marked done, by duty and period: it asks for no more action */
  done: ReadonlySet<string> = new Set()
): CalendarView {
  const items = inUse(all, answers);
  const shown = items.filter((i) => applies(i, answers));
  const over = (i: CalendarItem) => !!i.endsOn && i.endsOn < today;
  const at = (place: ReturnType<typeof placeOf>) => shown.filter((i) => placeOf(i) === place && !over(i));
  const dated = shown.filter((i) => placeOf(i) === "dated");
  const yearEnd = addMonths(today, LIST_MONTHS);
  const windowEnd = addMonths(today, WINDOW_MONTHS);
  const far = addMonths(today, FAR_MONTHS);
  const year = datedEntries(dated, today, yearEnd, cal);

  /* one-off deadlines, plus the first date of a filing that has not begun yet */
  const later = datedEntries(dated, addCalendarDays(yearEnd, 1), far, cal).filter(
    (e, i, all) =>
      isOneOff(e.item) ||
      (!year.some((y) => y.item === e.item) && all.findIndex((x) => x.item === e.item) === i)
  );

  const bigChanges: BigChange[] = startDays(items).map((c) => ({
    ...c,
    daysLeft: daysBetween(today, c.date),
    items: shown.filter((i) => i.startsOn === c.date && i.type !== "Regular filing"),
  }));

  const deadlines: Row[] = year.map((entry) => ({ kind: "Deadline", key: entry.key, date: entry.due, entry }));
  const starts: Row[] = bigChanges
    .filter((c) => c.items.length > 0 && c.date >= today && c.date <= yearEnd)
    .map((change) => ({ kind: "Rule starts", key: `starts:${change.date}`, date: change.date, change }));
  const main = [...deadlines, ...starts].sort(byDate);

  /* Preparation. A deadline inside the window already shows its own steps. */
  const prepare: Row[] = [];
  const addPrepare = (item: CalendarItem, entry: DatedEntry | null) => {
    const steps = [...planSteps(item, { deadline: entry && aimFor(entry) }, today, cal).values()].filter(
      (s) => s.date <= windowEnd
    );
    if (!steps.length) return;
    /* a suggested date that has passed needs action today */
    const first = steps.map((s) => s.date).sort()[0];
    prepare.push({
      kind: "Prepare",
      key: `prepare:${entry?.key ?? item.id}`,
      date: first < today ? today : first,
      item,
      entry,
      steps,
    });
  };
  for (const e of [...year, ...later]) if (e.due > windowEnd && !done.has(e.key)) addPrepare(e.item, e);
  for (const i of shown) {
    if (placeOf(i) !== "dated" && placeOf(i) !== "waiting-for-sebi" && i.startsOn && i.startsOn > today) addPrepare(i, null);
  }

  const inWindow = main.filter((r) => r.date <= windowEnd && !done.has(r.key));
  const windowRows = [...inWindow, ...prepare].sort(byDate);

  const lookBack = addMonths(today, -WINDOW_MONTHS);
  const gone = dated
    .map((i) => lastBefore(i, today, cal))
    .filter((e): e is DatedEntry => e !== null && !done.has(e.key))
    .sort((a, b) => (a.due > b.due ? -1 : a.due < b.due ? 1 : 0));
  const overdue = gone.filter((e) => e.due >= lookBack);

  const now = new Set([...overdue.map((e) => e.item), ...windowRows.flatMap(itemsOf)]);
  const nextDate = (i: CalendarItem): ISODate | null =>
    windowRows.find((r) => itemsOf(r).includes(i))?.date ??
    overdue.find((e) => e.item === i)?.due ??
    main.find((r) => itemsOf(r).includes(i))?.date ??
    later.find((e) => e.item === i)?.due ??
    null;
  const asked: Decision[] = OPEN_QUESTIONS.map((question) => {
    const mine = shown.filter((i) => i.openQuestions?.includes(question.number) || alsoFor(i, answers)?.openQuestion === question.number);
    return { question, items: mine, date: mine.map(nextDate).filter((d) => d !== null).sort()[0] ?? null };
  })
    .filter((d) => d.items.length)
    .sort((a, b) => (a.date === b.date ? 0 : a.date === null ? 1 : b.date === null ? -1 : a.date < b.date ? -1 : 1));
  const urgent = (d: Decision) => d.items.some((i) => now.has(i));

  const events = at("event");
  const noExactDate = at("no-exact-date");
  const waiting = at("waiting-for-sebi").map((item) => ({ item, entry: datesFor(item, today, far, cal)[0] ?? null }));
  const replaced = shown.filter(over);
  const hidden = items.filter((i) => !applies(i, answers));

  const months: CalendarView["months"] = [];
  for (const row of main) {
    const label = formatDate(row.date).replace(/^\d+ /, "");
    if (months.at(-1)?.label !== label) months.push({ label, rows: [] });
    months.at(-1)!.rows.push(row);
  }

  return {
    counts: {
      total: items.length,
      dated: at("dated").length,
      events: events.length,
      noExactDate: noExactDate.length,
      waiting: waiting.length,
      replaced: replaced.length,
      hidden: hidden.length,
    },
    overdue,
    overdueOlder: gone.filter((e) => e.due < lookBack),
    lookBack,
    decisions: asked.filter(urgent),
    decisionsLater: asked.filter((d) => !urgent(d)),
    nextDeadline: year.find((e) => !done.has(e.key)) ?? null,
    windowEnd,
    windowRows,
    deadlineCount: inWindow.filter((r) => r.kind === "Deadline").length,
    conditionalCount: inWindow.filter((r) => r.kind === "Deadline" && r.entry.item.onlyIf).length,
    bigChanges,
    months,
    later,
    events,
    noExactDate,
    replaced,
    waiting,
    hidden,
  };
}

/** The next date of a dated item, or its last one if it has gone by. */
export function nextEntry(item: CalendarItem, today: ISODate, cal: WorkingCalendar | null): DatedEntry | null {
  if (placeOf(item) !== "dated") return null;
  return (
    datesFor(item, today, addMonths(today, FAR_MONTHS), cal)[0] ??
    datesFor(item, addMonths(today, -FAR_MONTHS), today, cal).at(-1) ??
    null
  );
}

/** The steps to show on a row in the next months: what to do, by when and who. */
export function rowSteps(item: CalendarItem, plan: ReadonlyMap<string, PlannedStep>): string[] {
  return item.steps.map((s) => {
    const p = plan.get(s.id);
    const when = p ? `${stepDateText(p).replace(/\.$/, "")}. ` : "";
    return `${s.action}. ${when}${s.suggestedRole}`;
  });
}

/** The suggestion for one step. A date that has passed says so. */
export function stepDateText(s: PlannedStep): string {
  return s.passed ? `Should have started by ${formatDate(s.date)}. Start now.` : `${s.when} ${formatDate(s.date)}`;
}

/** What to show on a row. Null when nothing is uncertain. */
export function rowLabel(item: CalendarItem, entry: DatedEntry | null, answers: FirmAnswers = {}): string | null {
  const exempt = exemption(item, answers);
  if (exempt) return exempt.label;
  if (item.status === "Waiting for SEBI details") return null; /* the row already says so */
  if (entry?.certainty) return entry.certainty;
  return item.status === "Needs officer decision" ? item.status : null;
}

/** "Starts 24 December 2026", then "Now in force since 24 December 2026".
    Null for a rule that was already in force when this calendar was made. */
export function forceText(item: CalendarItem, today: ISODate): string | null {
  if (!item.startsOn) return null;
  return `${item.startsOn > today ? "Starts" : "Now in force since"} ${formatDate(item.startsOn)}`;
}

/** When a rule applies: "From 1 April 2027 until ...". A rule that was already
    in force has no start date of its own, so we name our oldest source. If a
    rule has not started, or we cannot tell, the data says so in forceNote. */
export function inForceText(item: CalendarItem): string {
  if (item.forceNote) return item.forceNote;
  const why = item.endedBy ? `because of ${SOURCES[item.endedBy.doc].shortName}, ${item.endedBy.paragraph}` : "when a newer rule replaces it";
  const until = item.endsOn ? ` Until ${formatDate(item.endsOn)}, ${why}.` : "";
  if (item.startsOn) return `From ${formatDate(item.startsOn)}.${until}`;
  const oldest = sourceStart(item);
  return `Already in force.${oldest ? ` Our oldest source for it applies from ${formatDate(oldest)}.` : ""}${until}`;
}

/** The first day any of an item's sources applied. */
export function sourceStart(item: CalendarItem): ISODate | null {
  const days = item.sources.map((s) => SOURCES[s.doc].effectiveFrom ?? SOURCES[s.doc].issuedOn);
  return days.filter((d) => d !== null).sort()[0] ?? null;
}

/** A reminder about the deadline that has just gone, if the item has one. */
export function lastTimeText(item: CalendarItem, today: ISODate, cal: WorkingCalendar | null): string | null {
  if (!item.lastTime) return null;
  const last = datesFor(item, addMonths(today, -FAR_MONTHS), addCalendarDays(today, -1), cal).at(-1);
  return last ? item.lastTime.replace("{last covers}", last.covers ?? "").replace("{last due}", formatDate(last.due)) : null;
}

/** "Within 7 working days". With two readings in different units, the earlier
    one depends on the date, so both are named. */
export function withinText(item: CalendarItem): string | null {
  const p = item.period;
  if (p.kind !== "after-event") return null;
  const say = sayAmount;
  if (p.waitFirst) return `Wait ${say(p.waitFirst.workingDays, "working days")}, then ${say(p.amount, unitOf(p))}`;
  const o = item.otherReading?.period;
  if (o?.kind !== "after-event") return `Within ${say(p.amount, unitOf(p))}`;
  const [first, second] = [p, o].sort((a, b) => a.amount - b.amount);
  if (first.unit === second.unit) return `Within ${say(first.amount, unitOf(first))}`;
  return `Within ${say(first.amount, unitOf(first))} or ${say(second.amount, unitOf(second))}, whichever is earlier`;
}

/** Said when the source does not say which kind of days it means. */
export function plainDaysText(item: CalendarItem): string | null {
  const plain = "plainDays" in item.period && item.period.plainDays;
  return plain ? 'The source says only "days". We count calendar days, because they end earlier.' : null;
}

/** "today", "in 15 days", "3 days ago" */
export function whenText(today: ISODate, date: ISODate): string {
  const n = daysBetween(today, date);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

/** "December 2026 report", or "For FY 2026-27" */
export function coversText(entry: DatedEntry): string | null {
  if (!entry.covers) return null;
  const monthly = entry.item.period.kind === "after-period-end" && entry.item.period.every === "month";
  return monthly ? `${entry.covers} report` : `For ${entry.covers}`;
}
