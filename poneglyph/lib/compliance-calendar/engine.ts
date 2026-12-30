/* Compliance Calendar: works out dates from the rule list.
   Pure functions. "Today", the firm's answers and any holiday list are always
   passed in. Nothing here reads the clock. */
import { addCalendarDays, addWorkingDays, isValidDate, isWorkingDay, previousWorkingDay, WEEKDAYS_ONLY, withHolidays } from "./dates";
import { FACTS } from "./facts";
import type { FirmAnswer, FirmQuestionId } from "./firm-questions";
import { MAIN_BUSINESS, UNANSWERED } from "./settings";
import { SAFER_LABEL, type CalendarItem, type Every, type ISODate, type LaterDeadline, type Period, type WorkingCalendar } from "./types";

export type FirmAnswers = Partial<Record<FirmQuestionId, FirmAnswer>>;

export const NO_EXACT_DATE = "No exact date given by SEBI";
export const HOLIDAYS_NOT_CHECKED =
  "Our holiday lists do not reach this date, so holidays were not checked. The real deadline may be later, so this date is the safer one.";

/* ── small date helpers ──────────────────────────────────────────────── */

const DAY_MS = 86_400_000;
const parse = (d: ISODate) => Date.parse(`${d}T00:00:00Z`);

function check(date: ISODate): void {
  if (!isValidDate(date)) throw new RangeError(`Not a real date: ${date}`);
}

export function daysBetween(from: ISODate, to: ISODate): number {
  check(from);
  check(to);
  return Math.round((parse(to) - parse(from)) / DAY_MS);
}

function monthEnd(year: number, month: number): ISODate {
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

/** Same day of the month, or the last day if that month is shorter. */
export function addMonths(date: ISODate, months: number): ISODate {
  check(date);
  const [y, m, d] = date.split("-").map(Number);
  const last = monthEnd(y, m + months);
  return `${last.slice(0, 8)}${String(Math.min(d, Number(last.slice(8)))).padStart(2, "0")}`;
}

/** The date in India at a given instant. The caller supplies the instant. */
export function dateInIndia(epochMs: number): ISODate {
  return new Date(epochMs + 330 * 60_000).toISOString().slice(0, 10);
}

/* ── due dates ───────────────────────────────────────────────────────── */

export interface Due {
  /** the legal date; never moved for a weekend */
  due: ISODate;
  /** the working day to aim for, when the due date is not one */
  suggested: ISODate | null;
  /** null when the count does not depend on working days */
  holidaysChecked: boolean | null;
  /** the later date if stock exchange holidays are no working days either, and
      which ones. Null when that changes nothing, or when the rule itself names
      the exchanges' days and the date shown already leaves the holidays out */
  holidays: { due: ISODate; names: string[] } | null;
  /** set when there are two readings and the earlier one is shown */
  certainty: typeof SAFER_LABEL | null;
  /** what the date shown is based on, when there are two readings */
  basis: string | null;
  /** the later reading, shown beside the date */
  other: { due: ISODate | null; text: string } | null;
}

type Counted = Pick<Due, "due" | "holidaysChecked" | "holidays">;

const fixed = (due: ISODate): Counted => ({ due, holidaysChecked: null, holidays: null });

/** Working days, counted Monday to Friday and again without the holidays. */
function countWorking(start: ISODate, run: (c: WorkingCalendar) => ISODate, cal: WorkingCalendar | null, exchangeDays = false): Counted {
  const { value, checked } = withHolidays(cal, run);
  const plain = run(WEEKDAYS_ONLY);
  if (exchangeDays || value === plain) return { due: value, holidaysChecked: checked, holidays: null };
  const names = cal!.holidays.filter((h) => h.date > start && h.date <= value).map((h) => h.name);
  return { due: plain, holidaysChecked: checked, holidays: { due: value, names } };
}

function count(start: ISODate, p: { amount: number; unit: "calendar days" | "working days" | "months"; exchangeDays?: true }, cal: WorkingCalendar | null): Counted {
  if (p.unit === "months") return fixed(addMonths(start, p.amount));
  if (p.unit === "calendar days") return fixed(addCalendarDays(start, p.amount));
  return countWorking(start, (c) => addWorkingDays(start, p.amount, c), cal, p.exchangeDays);
}

/** One way to read a rule, and what it is based on. */
type Reading = Counted & { basis: string };

/** With two readings, the earlier date is shown and the later one is named. */
function finish(first: Reading, second: Reading | null, cal: WorkingCalendar | null): Due {
  const two = second && second.due !== first.due;
  const [shown, later] = two && second.due < first.due ? [second, first] : [first, second];
  const basis = two ? shown.basis : null;
  const other = two ? { due: later!.due, text: later!.basis } : null;
  const { value: suggested } = withHolidays(cal, (c) =>
    isWorkingDay(shown.due, c) ? null : previousWorkingDay(shown.due, c)
  );
  /* a third date is only worth showing if it comes before the second */
  const holidays = shown.holidays && (!two || shown.holidays.due < later!.due) ? shown.holidays : null;
  return { due: shown.due, holidaysChecked: shown.holidaysChecked, holidays, suggested, certainty: two || holidays ? SAFER_LABEL : null, basis, other };
}

/** The first and the last way to count so many days or months from a date in the rule. */
function countAfterDate(item: CalendarItem, period: Extract<Period, { kind: "after-date" }>, cal: WorkingCalendar | null): [Reading, Reading] {
  const { unit, amount } = period;
  const day = formatDate(period.from);
  const last = count(period.from, { unit, amount }, cal);
  /* with day one counted, the period ends as if it began the day before */
  const first = unit === "months" ? fixed(addCalendarDays(last.due, -1)) : count(addCalendarDays(period.from, -1), { unit, amount }, cal);
  return [
    { ...first, basis: item.periodBasis ?? `${day} counts as day one` },
    { ...last, basis: `Counting starts the day after ${day}` },
  ];
}

/* ── repeating and one-off items ─────────────────────────────────────── */

export interface DatedEntry extends Due {
  item: CalendarItem;
  /** unique for each item and period */
  key: string;
  /** the period the filing covers, such as "December 2026" */
  covers: string | null;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function weekday(date: ISODate): string {
  check(date);
  return WEEKDAYS[new Date(parse(date)).getUTCDay()];
}

/** "11 January 2027" */
export function formatDate(date: ISODate): string {
  check(date);
  const [y, m, d] = date.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

const financialYear = (startYear: number) =>
  `FY ${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;

export function coversLabel(every: Every, end: ISODate, next: boolean): string {
  const [y, m] = end.split("-").map(Number);
  if (every === "month") return `${MONTHS[m - 1]} ${y}`;
  if (every !== "financial year") return `${every === "first half-year" ? "half-year" : "quarter"} ending ${Number(end.slice(8))} ${MONTHS[m - 1]} ${y}`;
  return financialYear(next ? y : y - 1);
}

const YEAR_END = FACTS["financial-year-end"].value;

/** Does a period of this kind end so many months into the financial year? 0 is its last month. */
function endsAfter(every: Every, months: number): boolean {
  switch (every) {
    case "month": return true;
    case "quarter": return months % 3 === 0;
    case "quarter, but not the last": return months !== 0 && months % 3 === 0;
    case "first half-year": return months === MONTHS.length - months;
    case "financial year": return months === 0;
  }
}

/** Every month, quarter, half-year or financial year end from `from` to `to`. */
export function periodEnds(every: Every, from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  const year = Number(from.slice(0, 4));
  for (let month = Number(from.slice(5, 7)); ; month++) {
    const end = monthEnd(year, month);
    if (end > to) return out;
    const m = Number(end.slice(5, 7));
    if (endsAfter(every, (m - YEAR_END.month + 12) % 12)) out.push(end);
  }
}

function inForce(item: CalendarItem, date: ISODate): boolean {
  return (!item.startsOn || date >= item.startsOn) && (!item.endsOn || date <= item.endsOn);
}

const WORKING_DAYS_IN_MONTH = 20;

/** How many months before today a period may have ended and still be due.
    One month more than needed, because it costs nothing. */
function lookBack(p: Period): number {
  if (p.kind === "after-financial-year") return MONTHS.length;
  const months = p.kind !== "after-period-end" ? 1 : p.unit === "months" ? p.amount : Math.ceil(p.amount / WORKING_DAYS_IN_MONTH);
  return months + 1;
}

const dayOf = (year: number, p: { month: number; day: number }): ISODate =>
  `${year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;

/** Every due date of one item from `today` to `until`, both included. */
export function datesFor(
  item: CalendarItem,
  today: ISODate,
  until: ISODate,
  cal: WorkingCalendar | null
): DatedEntry[] {
  check(today);
  check(until);
  const p = item.period;
  const out: DatedEntry[] = [];
  const add = (due: Due, covers: string | null, id: string) => {
    if (due.due >= today && due.due <= until && inForce(item, due.due)) {
      out.push({ ...due, item, covers, key: `${item.id}:${id}` });
    }
  };

  if (p.kind === "after-period-end" || p.kind === "day-of-next-month" || p.kind === "after-financial-year") {
    const every = p.kind === "day-of-next-month" ? "month" : p.kind === "after-financial-year" ? "financial year" : p.every;
    for (const end of periodEnds(every, addMonths(today, -lookBack(p)), until)) {
      const counted =
        p.kind === "day-of-next-month"
          ? fixed(addCalendarDays(end, p.day))
          : p.kind === "after-financial-year"
            ? fixed(dayOf(Number(end.slice(0, 4)), p))
            : count(end, p, cal);
      const o = item.otherReading;
      const second = o?.period.kind === "after-period-end" ? { ...count(end, o.period, cal), basis: o.basis } : null;
      let due = finish({ ...counted, basis: item.periodBasis ?? "" }, second, cal);
      /* the safer date has passed but the later one has not: show the later one */
      if (due.other?.due && due.due < today) {
        const { due: later, text } = due.other;
        due = { ...finish({ ...counted, due: later, holidays: null, basis: text }, null, cal), basis: text, other: { due: due.due, text: due.basis! } };
      }
      /* the period ended before the rule began, so this filing may not count */
      const unclear = item.unclearFirst && item.startsOn && end < item.startsOn;
      const next = p.kind === "after-period-end" && p.covers === "the year that starts";
      add(
        unclear ? { ...due, certainty: SAFER_LABEL, other: { due: null, text: item.unclearFirst! } } : due,
        coversLabel(every, end, next),
        end
      );
    }
  } else if (p.kind === "after-calendar-year") {
    for (let year = Number(today.slice(0, 4)); year <= Number(until.slice(0, 4)); year++) {
      add(finish({ ...fixed(dayOf(year, p)), basis: "" }, null, cal), `calendar year ${year - 1}`, String(year - 1));
    }
  } else if (p.kind === "after-date") {
    add(finish(...countAfterDate(item, p, cal), cal), null, "once");
  } else if (p.kind === "fixed-date") {
    add(finish({ ...fixed(p.date), basis: "" }, null, cal), null, "once");
  }
  return out;
}

/** All dated entries, nearest first. Items with the same date keep list order. */
export function datedEntries(
  items: readonly CalendarItem[],
  today: ISODate,
  until: ISODate,
  cal: WorkingCalendar | null
): DatedEntry[] {
  return items
    .flatMap((i) => datesFor(i, today, until, cal))
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
}

/* ── "if this happens" ───────────────────────────────────────────────── */

export type EventDue =
  /** waitEnds: last day of the waiting time, if the rule has one */
  | ({ kind: "date"; waitEnds: ISODate | null } & Due)
  /** too short for a date: act straight away */
  | { kind: "hours"; hours: number }
  /** this version of the rule does not cover that date */
  | { kind: "not-in-force"; startsOn: ISODate | null; endsOn: ISODate | null };

/** The version of a rule that was in force on a date. The rule itself if none was. */
export function versionOn(items: readonly CalendarItem[], item: CalendarItem, date: ISODate): CalendarItem {
  let v: CalendarItem | undefined = item;
  while (v?.startsOn && date < v.startsOn) v = v.replaces ? items.find((i) => i.id === v!.replaces) : undefined;
  while (v?.endsOn && date > v.endsOn) v = v.replacedBy ? items.find((i) => i.id === v!.replacedBy) : undefined;
  return v ?? item;
}

export function deadlineAfter(item: CalendarItem, happenedOn: ISODate, cal: WorkingCalendar | null): EventDue {
  check(happenedOn);
  const p = item.period;
  if (p.kind !== "after-event") throw new Error(`${item.id} does not start from an event`);
  if (!inForce(item, happenedOn)) {
    return { kind: "not-in-force", startsOn: item.startsOn, endsOn: item.endsOn ?? null };
  }
  if (p.unit === "hours") return { kind: "hours", hours: p.amount };
  const startOf = (q: typeof p) =>
    q.fromMonthEnd ? monthEnd(Number(happenedOn.slice(0, 4)), Number(happenedOn.slice(5, 7))) : happenedOn;

  const o = item.otherReading;
  const applies = o && (!o.from || happenedOn >= o.from);
  const q = o?.period;
  const second = applies && q?.kind === "after-event" && q.unit !== "hours" ? { ...count(startOf(q), { ...q, unit: q.unit }, cal), basis: o!.basis } : null;
  const wait = p.waitFirst;
  const waitOver = (c: WorkingCalendar) => addWorkingDays(happenedOn, wait!.workingDays, c);
  const first = wait
    ? countWorking(happenedOn, (c) => addWorkingDays(waitOver(c), p.amount, c), cal)
    : count(startOf(p), { ...p, unit: p.unit }, cal);
  /* acting before the waiting time is over would be too early, so that ends on
     the later day. With many holidays that day can pass the deadline: then both
     are counted Monday to Friday */
  const late = wait ? withHolidays(cal, waitOver).value : null;
  const waitEnds = late && late >= first.due ? waitOver(WEEKDAYS_ONLY) : late;
  return { kind: "date", waitEnds, ...finish({ ...first, basis: item.periodBasis ?? "" }, second, cal) };
}

/** Every further deadline that starts from the same event, in the order of the data. */
export function laterDeadlines(item: CalendarItem, happenedOn: ISODate, cal: WorkingCalendar | null): (Due & LaterDeadline)[] {
  check(happenedOn);
  if (!inForce(item, happenedOn)) return [];
  return (item.later ?? []).map((l) => ({ ...l, ...finish({ ...count(happenedOn, l, cal), basis: "" }, null, cal) }));
}

/* ── which items apply, and where they are shown ─────────────────────── */

/** What a question counts as: the firm's answer, or "not sure" until it gives
    one. A question about another business counts as "no" until then. */
export const answerTo = (question: FirmQuestionId, answers: FirmAnswers): FirmAnswer => answers[question] ?? UNANSWERED[question] ?? "not-sure";

/** "Not sure" always keeps the item. */
export function applies(item: CalendarItem, answers: FirmAnswers): boolean {
  const d = item.appliesTo.decidedBy;
  if (!d) return true;
  const a = answerTo(d.question, answers);
  return a === "not-sure" || (d.appliesWhen as readonly FirmAnswer[]).includes(a);
}

/** The firm does not have the business that this question is about. */
const without = (question: FirmQuestionId, answers: FirmAnswers) => question in UNANSWERED && answerTo(question, answers) === "no";

/** The items for the businesses the firm has. The rest are left out before
    anything is counted: they are not "hidden", they were never part of the page. */
export function inUse(items: readonly CalendarItem[], answers: FirmAnswers): CalendarItem[] {
  return items.filter((i) => {
    const question = i.appliesTo.decidedBy?.question;
    if (question && question in UNANSWERED) return !without(question, answers);
    /* a firm without the main business keeps only what binds its other one too */
    return !without(MAIN_BUSINESS, answers) || !!alsoFor(i, answers);
  });
}

/** The questions that decide something for this firm. */
export function questionsFor<Q extends { id: FirmQuestionId }>(questions: readonly Q[], items: readonly CalendarItem[], answers: FirmAnswers): Q[] {
  const used = new Set(inUse(items, answers).flatMap((i) => [i.appliesTo.decidedBy?.question, i.maybeExempt?.question, i.watch?.question]));
  return questions.filter((q) => q.id in UNANSWERED || used.has(q.id));
}

/** Who else a duty binds, when the firm has that business. */
export function alsoFor(item: CalendarItem, answers: FirmAnswers): CalendarItem["alsoFor"] | null {
  const a = item.alsoFor;
  if (!a || without(a.question, answers)) return null;
  return without(MAIN_BUSINESS, answers) ? { ...a, text: a.text.replace(/^Also binds/, "Binds").replace(/^May also bind/, "May bind") } : a;
}

/** True when the item is shown only because the firm has not answered. */
export function shownBecauseUnsure(item: CalendarItem, answers: FirmAnswers): boolean {
  const d = item.appliesTo.decidedBy;
  return !!d && !d.sure && answerTo(d.question, answers) === "not-sure";
}

export type Place = "dated" | "event" | "no-exact-date" | "waiting-for-sebi";

/** Every item belongs in exactly one place. */
export function placeOf(item: CalendarItem): Place {
  if (item.status === "Waiting for SEBI details") return "waiting-for-sebi";
  if (item.happens) return "event";
  switch (item.period.kind) {
    case "after-event":
      return "event";
    case "repeats":
    case "ongoing":
    case "not-known":
      return "no-exact-date";
    default:
      return "dated";
  }
}

/** What to say for an item with no date. */
export function noDateText(item: CalendarItem, today: ISODate): string {
  if (item.happens) return "No number of days";
  /* a rule that simply applies: there is no filing, so no date is missing */
  if (item.period.kind === "ongoing") {
    if (!item.startsOn) return "Applies now";
    return item.startsOn > today ? `Applies from ${formatDate(item.startsOn)}` : "Now in force";
  }
  return item.period.kind === "not-known" ? item.period.label : NO_EXACT_DATE;
}

/** Set when the firm's answer means that a duty probably does not apply. */
export function exemption(item: CalendarItem, answers: FirmAnswers): CalendarItem["maybeExempt"] | null {
  const e = item.maybeExempt;
  return e?.answers.includes(answerTo(e.question, answers)) ? e : null;
}

/** Warnings to show beside one firm question, for the answer given. */
export function warningsFor(items: readonly CalendarItem[], question: FirmQuestionId, answers: FirmAnswers): string[] {
  const a = answerTo(question, answers);
  return items.flatMap((i) => (i.watch?.question === question && i.watch.answers.includes(a) ? [i.watch.text] : []));
}
