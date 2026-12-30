/* Compliance Calendar: shared types. No date logic here, and no SEBI numbers.
   All dates are "YYYY-MM-DD" and all times are "HH:MM", both in IST. */
import type { FirmAnswer, FirmQuestionId } from "./firm-questions";
import type { SourceId } from "./sources";

export type ISODate = string;

/** Which days are working days. Always passed in, never assumed. */
export interface WorkingCalendar {
  label: string;
  from: ISODate;
  to: ISODate;
  holidays: readonly { date: ISODate; name: string }[];
}

export type ItemType = "Regular filing" | "New rule" | "Transition deadline";

export type Status =
  | "Checked against official text"
  | "Checked against a copy"
  | "Waiting for SEBI details"
  | "Needs officer decision"
  /** came in through the New Rules page */
  | "Drafted by AI, approved by the officer";

export type Label = "Required by SEBI" | "Required by law" | "APMI best practice" | "Our suggestion";

export interface SourceRef {
  doc: SourceId;
  paragraph: string;
  /** the source's exact words, checked again after writing */
  quote?: string;
  /** the words come from a table or a picture, so they were compared by eye */
  byEye?: true;
}

export type Unit = "calendar days" | "working days" | "months" | "hours";

/* ── facts: one number from one source ───────────────────────────────── */

export type FactValue =
  | { kind: "date"; date: ISODate }
  /** a day that comes back every year */
  | { kind: "day"; month: number; day: number }
  /** "days": the source does not say which kind */
  | { kind: "period"; amount: number; unit: Unit | "days" | "years" }
  | { kind: "money"; rupees: number }
  | { kind: "percent"; percent: number }
  | { kind: "count"; count: number; of: string }
  /** worked out: a percentage of an amount of money */
  | { kind: "share"; percent: string; of: string };

export interface Fact {
  value: FactValue;
  source: SourceRef & { quote: string };
  /** heading for the day, when rules start on it */
  title?: string;
}

export type Facts = Readonly<Record<string, Fact>>;

/* ── when something is due ───────────────────────────────────────────── */

export type Every =
  | "month"
  | "quarter"
  | "financial year"
  /** the yearly report covers the last quarter, so that one is left out */
  | "quarter, but not the last"
  /** April to September */
  | "first half-year";

/** plainDays: the source says only "days". We count calendar days, which end
    earlier, and the page says so. */
export type Period =
  /** so many days or months after a month, quarter or financial year ends */
  | { kind: "after-period-end"; every: Every; amount: number; unit: Exclude<Unit, "hours">; covers?: "the year that starts"; plainDays?: true }
  /** by a fixed day of the next month */
  | { kind: "day-of-next-month"; day: number }
  /** by a fixed day of the year after each calendar year */
  | { kind: "after-calendar-year"; month: number; day: number }
  /** by a fixed day after each financial year, in the same calendar year */
  | { kind: "after-financial-year"; month: number; day: number }
  /** repeats, but the source gives no number of days after the period ends */
  | { kind: "repeats"; every: Every; note: string }
  /** starts when something happens at the firm. waitFirst: the days are counted
      only after this many working days have gone by. exchangeDays: the source
      itself says that these are working days of the stock exchanges */
  | { kind: "after-event"; event: string; amount: number; unit: Unit; fromMonthEnd?: true; waitFirst?: { workingDays: number; then: string }; plainDays?: true; exchangeDays?: true }
  /** one-off period counted from a date in the rule. No source says whether that
      date is itself day one, so the engine works out both and shows the earlier. */
  | { kind: "after-date"; from: ISODate; amount: number; unit: Exclude<Unit, "hours"> }
  /** a date named in the rule */
  | { kind: "fixed-date"; date: ISODate }
  /** in force from the start date, with no filing date */
  | { kind: "ongoing"; note: string }
  /** no date can be stated yet; the note says why */
  | { kind: "not-known"; label: "Date not confirmed" | "Depends on your firm"; note: string };

export interface AppliesTo {
  who: string;
  /** null: applies to every registered PMS */
  decidedBy: null | {
    question: FirmQuestionId;
    /** The answers that make the item apply. "Not sure" always keeps it visible. */
    appliesWhen: readonly Exclude<FirmAnswer, "not-sure">[];
    /** true when only one answer leaves it out, and "not sure" is not that one */
    sure?: true;
  };
}

/** A duty that also binds another business of the firm, such as an AIF. It is
    shown once, with these words, when the firm says that it has that business. */
export interface AlsoFor {
  question: FirmQuestionId;
  text: string;
  /** null: no source says so clearly, and `openQuestion` asks the officer */
  source: (SourceRef & { quote: string }) | null;
  openQuestion?: number;
}

export interface Step {
  id: string;
  action: string;
  /** Always "Our suggestion", whatever the step's own label says. */
  suggestedRole: string;
  evidence: string;
  /** ids of steps in the same item that come first */
  dependsOn: readonly string[];
  /** Whether SEBI requires the action itself */
  label: Label;
}

/** When to do a step. Always our suggestion, never SEBI's. */
export interface Timing {
  when: "Start by" | "Finish by";
  /** how long before the anchor; 0 means on the day */
  amount: number;
  unit: "working days" | "weeks";
  /** "deadline": the filing deadline, or the last working day before a rule starts.
      "rule start": always the latter, for an item that also has its own deadline.
      "event": the day it happened. */
  anchor: "deadline" | "rule start" | "event";
  /** id of the later deadline this step belongs to, instead of the first one */
  of?: string;
  label: "Our suggestion";
}

/** Where an item is filed. A place is named only when a source names it. */
export type Filing =
  | { kind: "named"; text: string; link?: { label: string; href: string }; source: SourceRef }
  /** instructions that SEBI has asked for, but that we have not found yet */
  | { kind: "expected"; text: string; lastChecked: string }
  /** it must be filed, but no source says how */
  | { kind: "not-confirmed"; note?: string }
  /** nothing goes to SEBI or APMI */
  | { kind: "none"; text: string };

/** A second way to read the same rule. The earlier date is always the one shown. */
export interface OtherReading {
  period: Period;
  /** what this reading is based on */
  basis: string;
  /** only for events on or after this date */
  from?: ISODate;
}

/** Another deadline that starts from the same event. */
export interface LaterDeadline {
  id: string;
  what: string;
  amount: number;
  unit: Exclude<Unit, "hours">;
  /** the period in the source's own words, such as "7 days" */
  within: string;
}

/** One duty. Words in {braces} are filled in from the data by prepare.ts, so a
    number is typed only once. */
export interface CalendarItem {
  id: string;
  title: string;
  type: ItemType;
  duty: string;
  /** shown on the row when there may be nothing to report */
  onlyIf?: string;
  sources: readonly SourceRef[];
  period: Period;
  /** what starts this duty, when the source gives no number of days after it */
  happens?: string;
  /** what `period` is based on, when there is a second reading */
  periodBasis?: string;
  otherReading?: OtherReading;
  /** the first period ended before the rule started, so it may not count. We
      show it, to be safe. The note says why. */
  unclearFirst?: string;
  /** more deadlines counted from the same event as `period` */
  later?: readonly LaterDeadline[];
  /** first day the rule applies; null means it was already in force */
  startsOn: ISODate | null;
  /** shown in place of "Already in force" when that is not so, or not certain */
  forceNote?: string;
  /** last day this version applies. Worked out from the rule that replaces it */
  endsOn?: ISODate;
  /** id of the older version, which ends the day before this one starts */
  replaces?: string;
  /** id of the newer version. Worked out */
  replacedBy?: string;
  /** set when SEBI ended the duty and put nothing in its place */
  endedBy?: SourceRef;
  /** heading for the day this rule starts. Worked out from the facts */
  startTitle?: string;
  appliesTo: AppliesTo;
  alsoFor?: AlsoFor;
  /** only where there is a change */
  change?: { oldRule: string; newRule: string };
  steps: readonly Step[];
  /** by step id. Always our suggestion */
  timing?: Readonly<Record<string, Timing>>;
  filing?: readonly Filing[];
  label: Label;
  status: Status;
  /** from this day the date may change, because an older circular carries on */
  mayChangeFrom?: ISODate;
  notes?: readonly string[];
  /** a reminder about the deadline that has just gone, if there was one */
  lastTime?: string;
  /** answers that probably free the firm from this duty. It stays on the page */
  maybeExempt?: { question: FirmQuestionId; answers: readonly FirmAnswer[]; label: string; why: string };
  /** a warning beside one firm question, for some of its answers */
  watch?: { question: FirmQuestionId; answers: readonly FirmAnswer[]; text: string };
  /** numbers in open-questions.ts */
  openQuestions?: readonly number[];
}

/** A period in the data files may take its length from a fact. */
export type RawPeriod = Period | { kind: "after-event"; event: string; fact: string };

/** An item as typed in the data files. Any date in it may be the name of a fact. */
export interface RawItem extends Omit<CalendarItem, "period" | "otherReading" | "later" | "endsOn" | "replacedBy" | "endedBy" | "startTitle"> {
  period: RawPeriod;
  otherReading?: Omit<OtherReading, "period"> & { period: RawPeriod };
  /** `fact` is the name of a period in facts.ts */
  later?: readonly { id: string; what: string; fact: string }[];
}

export interface Topic<T = CalendarItem> {
  title: string;
  items: readonly T[];
}

export const MAY_CHANGE_NOTE = "May change if SEBI issues a new circular";

export const SAFER_LABEL = "Safer date, needs officer decision";

export const NOT_CONFIRMED = "Filing method not confirmed";

export const EXPECTED = "Expected, not found yet";

/** Shorthand used by the data files. A step is a suggestion unless marked. */
export function step(
  id: string,
  action: string,
  suggestedRole: string,
  evidence: string,
  dependsOn: readonly string[] = [],
  label: Label = "Our suggestion"
): Step {
  return { id, action, suggestedRole, evidence, dependsOn, label };
}

/* Shorthand for suggested times. The numbers themselves are in the data files. */
const timing = (when: Timing["when"], amount: number, unit: Timing["unit"], anchor: Timing["anchor"] = "deadline"): Timing => ({ when, amount, unit, anchor, label: "Our suggestion" });
export const finishDays = (n: number) => timing("Finish by", n, "working days");
export const startDays = (n: number) => timing("Start by", n, "working days");
export const finishWeeks = (n: number) => timing("Finish by", n, "weeks");
export const startWeeks = (n: number) => timing("Start by", n, "weeks");
/** for a step that belongs to one of the item's later deadlines */
export const finishDaysBefore = (n: number, later: string): Timing => ({ ...finishDays(n), of: later });
export const beforeRuleStarts = (weeks: number) => timing("Finish by", weeks, "weeks", "rule start");
export const sameDay = timing("Finish by", 0, "working days", "event");
