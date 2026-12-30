import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addWorkingDays,
  CalendarRangeError,
  isWorkingDay,
  isValidDate,
  nextWorkingDay,
  previousWorkingDay,
} from "@/lib/compliance-calendar/dates";
import type { WorkingCalendar } from "@/lib/compliance-calendar/types";

const plain: WorkingCalendar = {
  label: "test",
  from: "2026-10-01",
  to: "2027-04-30",
  holidays: [],
};
const withHolidays = (...dates: string[]): WorkingCalendar => ({
  ...plain,
  holidays: dates.map((date) => ({ date, name: "test holiday" })),
});

test("weekends and listed holidays are not working days", () => {
  assert.equal(isWorkingDay("2026-11-13", plain), true); // Friday
  assert.equal(isWorkingDay("2026-11-14", plain), false); // Saturday
  assert.equal(isWorkingDay("2026-11-15", plain), false); // Sunday
  assert.equal(isWorkingDay("2026-11-16", withHolidays("2026-11-16")), false);
});

test("counting from a Tuesday, day 5 is next Tuesday, day 6 is next Wednesday", () => {
  assert.equal(addWorkingDays("2026-11-10", 5, plain), "2026-11-17");
  assert.equal(addWorkingDays("2026-11-10", 6, plain), "2026-11-18");
});

test("a holiday in the window pushes day 5 and day 6 back by one working day", () => {
  const cal = withHolidays("2026-11-12");
  assert.equal(addWorkingDays("2026-11-10", 5, cal), "2026-11-18");
  assert.equal(addWorkingDays("2026-11-10", 6, cal), "2026-11-19");
});

test("next and previous working day skip weekends and holidays", () => {
  assert.equal(nextWorkingDay("2026-11-13", plain), "2026-11-16");
  assert.equal(previousWorkingDay("2026-11-16", plain), "2026-11-13");
  assert.equal(previousWorkingDay("2026-11-16", withHolidays("2026-11-13")), "2026-11-12");
});

test("month and year ends are counted correctly", () => {
  assert.equal(addWorkingDays("2026-12-28", 5, plain), "2027-01-04");
});

test("dates outside the calendar are refused, not guessed", () => {
  assert.throws(() => addWorkingDays("2027-04-28", 5, plain), CalendarRangeError);
  assert.throws(() => isWorkingDay("2026-09-30", plain), CalendarRangeError);
});

test("impossible dates and times are recognised", () => {
  assert.equal(isValidDate("2027-02-28"), true);
  assert.equal(isValidDate("2027-02-30"), false);
  assert.equal(isValidDate("10/11/2026"), false);
});
