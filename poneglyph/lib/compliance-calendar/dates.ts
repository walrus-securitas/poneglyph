/* Compliance Calendar: date and working-day arithmetic. The calendar is always passed in, and
   nothing here reads the clock. */
import type { ISODate, WorkingCalendar } from "./types";

const DAY_MS = 86_400_000;

/** A date the calendar does not cover. Better to stop than to guess. */
export class CalendarRangeError extends Error {}

export function isValidDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const t = Date.parse(`${s}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s;
}

export function addCalendarDays(date: ISODate, days: number): ISODate {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export function isWorkingDay(date: ISODate, cal: WorkingCalendar): boolean {
  if (date < cal.from || date > cal.to) {
    throw new CalendarRangeError(`${date} is outside the calendar (${cal.from} to ${cal.to})`);
  }
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return weekday !== 0 && weekday !== 6 && !cal.holidays.some((h) => h.date === date);
}

function step(date: ISODate, direction: 1 | -1, cal: WorkingCalendar): ISODate {
  let d = addCalendarDays(date, direction);
  while (!isWorkingDay(d, cal)) d = addCalendarDays(d, direction);
  return d;
}

export const nextWorkingDay = (date: ISODate, cal: WorkingCalendar) => step(date, 1, cal);
export const previousWorkingDay = (date: ISODate, cal: WorkingCalendar) => step(date, -1, cal);

/** The start date is day 0. */
export function addWorkingDays(date: ISODate, count: number, cal: WorkingCalendar): ISODate {
  let d = date;
  for (let i = 0; i < count; i++) d = nextWorkingDay(d, cal);
  return d;
}

/** Monday to Friday, with no holidays. */
export const WEEKDAYS_ONLY: WorkingCalendar = { label: "Monday to Friday", from: "0000-01-01", to: "9999-12-31", holidays: [] };

/** Runs a calculation with the holiday list. If there is none, or it does not
    cover the dates needed, falls back to weekends only and says so. */
export function withHolidays<T>(cal: WorkingCalendar | null, run: (c: WorkingCalendar) => T): { value: T; checked: boolean } {
  if (cal) {
    try {
      return { value: run(cal), checked: true };
    } catch (e) {
      if (!(e instanceof CalendarRangeError)) throw e;
    }
  }
  return { value: run(WEEKDAYS_ONLY), checked: false };
}
