/* Compliance Calendar: when to do each step. Every timing is OUR suggestion,
   typed in the data beside the duty and counted back from the deadline (or from
   the day a rule starts). None comes from SEBI. Items with no deadline have no
   timings: there is nothing to count back from. */
import { addCalendarDays, isWorkingDay, previousWorkingDay, withHolidays } from "./dates";
import { sayAmount } from "./prepare";
import type { CalendarItem, ISODate, Step, Timing, WorkingCalendar } from "./types";

export interface PlannedStep {
  step: Step;
  when: Timing["when"];
  label: Timing["label"];
  date: ISODate;
  /** the suggested date is before today */
  passed: boolean;
}

export interface Anchors {
  /** the working day to aim for: the due date, or the weekday before it */
  deadline?: ISODate | null;
  /** the day it happened, for "If this happens" */
  event?: ISODate | null;
  /** the same for each later deadline, by its id */
  later?: ReadonlyMap<string, ISODate>;
}

/** The last working day before the item's rule starts. */
function ruleStart(item: CalendarItem, cal: WorkingCalendar): ISODate | null {
  return item.startsOn ? previousWorkingDay(item.startsOn, cal) : null;
}

function countBack(anchor: ISODate, timing: Timing, cal: WorkingCalendar): ISODate {
  if (timing.unit === "weeks") {
    const d = addCalendarDays(anchor, -7 * timing.amount);
    return isWorkingDay(d, cal) ? d : previousWorkingDay(d, cal);
  }
  let d = anchor;
  for (let n = 0; n < timing.amount; n++) d = previousWorkingDay(d, cal);
  return d;
}

/** Suggested date for each step, or null where there is nothing to count from.
    Counted back over weekends and stock exchange holidays, so it can only come
    earlier. */
export function planSteps(item: CalendarItem, anchors: Anchors, today: ISODate, cal: WorkingCalendar | null): Map<string, PlannedStep> {
  return withHolidays(cal, (c) => plan(item, anchors, today, c)).value;
}

function plan(item: CalendarItem, anchors: Anchors, today: ISODate, cal: WorkingCalendar): Map<string, PlannedStep> {
  const out = new Map<string, PlannedStep>();
  const start = ruleStart(item, cal);
  const main = anchors.deadline ?? (item.period.kind === "ongoing" ? start : null);
  for (const step of item.steps) {
    const timing = item.timing?.[step.id];
    if (!timing) continue;
    const anchor = timing.anchor === "event" ? (anchors.event ?? null) : timing.anchor === "rule start" ? start : timing.of ? anchors.later?.get(timing.of) : main;
    if (!anchor) continue;
    let date = countBack(anchor, timing, cal);
    /* nothing can be done before the event itself */
    if (anchors.event && timing.anchor === "deadline" && date < anchors.event) date = anchors.event;
    out.set(step.id, { step, when: timing.when, label: timing.label, date, passed: date < today });
  }
  /* weeks and working days are counted apart, so a holiday can put a step after
     one that needs it. It then moves to the same day */
  for (const step of [...item.steps].reverse()) {
    const next = out.get(step.id);
    for (const id of step.dependsOn) {
      const s = out.get(id);
      if (next && s && s.date > next.date) out.set(id, { ...s, date: next.date, passed: next.date < today });
    }
  }
  return out;
}

/** "Finish by: 3 working days before the deadline", for when no date is known yet */
export function timingText(item: CalendarItem, step: Step): string | null {
  const timing = item.timing?.[step.id];
  if (!timing) return null;
  if (timing.anchor === "event") return `${timing.when}: the day it happens`;
  const end = timing.of ? "its own deadline" : "the deadline";
  return timing.amount ? `${timing.when}: ${sayAmount(timing.amount, timing.unit)} before ${end}` : `${timing.when}: ${end}`;
}
