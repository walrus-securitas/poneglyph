import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addMonths,
  applies,
  dateInIndia,
  datedEntries,
  datesFor,
  daysBetween,
  deadlineAfter,
  HOLIDAYS_NOT_CHECKED,
  noDateText,
  placeOf,
  shownBecauseUnsure,
  versionOn,
  warningsFor,
  type FirmAnswers,
} from "@/lib/compliance-calendar/engine";
import { FIRM_QUESTIONS } from "@/lib/compliance-calendar/firm-questions";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { SAFER_LABEL, type WorkingCalendar } from "@/lib/compliance-calendar/types";

const TODAY = "2026-12-23";
const item = (id: string) => {
  const found = ALL_ITEMS.find((i) => i.id === id);
  assert.ok(found, `no item ${id}`);
  return found;
};
const list = (id: string, today = TODAY, until = "2028-12-31", cal: WorkingCalendar | null = null) =>
  datesFor(item(id), today, until, cal);
const dueFor = (id: string, covers: string, today = TODAY) => {
  const hit = list(id, today).find((e) => e.covers === covers);
  assert.ok(hit, `${id} has nothing for ${covers}`);
  return hit;
};
const after = (id: string, date: string, cal: WorkingCalendar | null = null) => {
  const r = deadlineAfter(item(id), date, cal);
  assert.equal(r.kind, "date");
  return r as Extract<typeof r, { kind: "date" }>;
};
const holidays = (...dates: string[]): WorkingCalendar => ({
  label: "test",
  from: "2026-12-01",
  to: "2027-12-31",
  holidays: dates.map((date) => ({ date, name: "test holiday" })),
});

/* ── the approved dates ── */

test("monthly reports to SEBI and APMI: 7 working days after month end", () => {
  assert.equal(dueFor("monthly-report", "December 2026").due, "2027-01-11");
  assert.equal(dueFor("monthly-report", "January 2027").due, "2027-02-09");
  assert.equal(dueFor("monthly-report", "March 2027").due, "2027-04-09");
});

test("December complaints data is due 7 January 2027", () => {
  assert.equal(dueFor("complaints-on-website", "December 2026").due, "2027-01-07");
});

test("quarter ending 31 December 2026: offsite data and cyber report due 15 January 2027", () => {
  for (const id of ["offsite-inspection-data", "cyber-quarterly-report"]) {
    assert.equal(dueFor(id, "quarter ending 31 December 2026").due, "2027-01-15");
  }
});

test("yearly filings for FY 2026-27", () => {
  assert.equal(dueFor("distributor-self-certification", "FY 2026-27").due, "2027-04-15");
  assert.equal(dueFor("governance-report", "FY 2026-27").due, "2027-04-30");
  assert.equal(dueFor("accessibility-annual", "FY 2026-27").due, "2027-04-30");
  assert.equal(dueFor("net-worth-certificate", "FY 2026-27").due, "2027-09-30");
});

test("60-day filings: 30 May 2027 is a Sunday, so the legal date stays and 28 May is suggested", () => {
  for (const id of ["compliance-certificate", "performance-confirmation", "performance-audit-report"]) {
    const e = dueFor(id, "FY 2026-27");
    assert.equal(e.due, "2027-05-30");
    assert.equal(e.suggested, "2027-05-28");
  }
});

test("accessibility: 31 January 2027 is a Sunday, so 29 January is suggested", () => {
  const [e] = list("accessibility-audit");
  assert.equal(e.due, "2027-01-31");
  assert.equal(e.suggested, "2027-01-29");
});

test("23 December 2026 to 1 April 2027 is 99 days", () => {
  assert.equal(daysBetween(TODAY, "2027-04-01"), 99);
  assert.equal(daysBetween(TODAY, "2027-04-08"), 106);
});

test("monitoring module: SEBI's letter gives 60 days, the portal manual 21, so plan for 21 April 2027", () => {
  const [e] = list("compliance-monitoring-module");
  assert.deepEqual([e.due, e.suggested, e.covers, e.certainty], ["2027-04-21", null, "FY 2026-27", "Safer date, needs officer decision"]);
  assert.equal(e.other?.due, "2027-05-30");
  assert.match(e.other!.text, /60 days/);
});

test("when the safer date has passed, the filing stays until SEBI's own date, 30 May 2027", () => {
  const on = (today: string) => datesFor(ALL_ITEMS.find((i) => i.id === "compliance-monitoring-module")!, today, "2028-03-31", null)[0];
  assert.equal(on("2027-04-21").due, "2027-04-21");
  for (const day of ["2027-04-22", "2027-05-30"]) {
    const e = on(day);
    assert.deepEqual([e.due, e.suggested, e.covers, e.certainty, e.other?.due], ["2027-05-30", "2027-05-28", "FY 2026-27", null, "2027-04-21"], day);
    assert.match(e.basis ?? "", /60 days/);
  }
});

test("the security test for a year starts by 30 June of that year", () => {
  assert.equal(dueFor("cyber-vapt-start", "FY 2027-28").due, "2027-06-30");
});

/* ── weekends and holidays ── */

test("a due date on a working day has no suggested date", () => {
  assert.equal(dueFor("governance-report", "FY 2026-27").suggested, null);
});

test("with no holiday list, working-day dates say holidays were not checked", () => {
  assert.equal(dueFor("monthly-report", "December 2026").holidaysChecked, false);
  assert.equal(dueFor("complaints-on-website", "December 2026").holidaysChecked, null);
  assert.match(HOLIDAYS_NOT_CHECKED, /may be later, so this date is the safer one/);
});

test("a holiday never moves the date shown: the later date stands beside it, and an uncovered date says so", () => {
  const cal = holidays("2027-01-06");
  const [covered] = list("monthly-report", TODAY, "2027-01-31", cal);
  assert.deepEqual([covered.due, covered.holidays?.due, covered.holidaysChecked], ["2027-01-11", "2027-01-12", true]);
  const [outside] = list("monthly-report", "2028-01-01", "2028-01-31", cal);
  assert.equal(outside.holidaysChecked, false);
});

test("a holiday on the suggested day moves the suggestion earlier, never the legal date", () => {
  const e = list("accessibility-audit", TODAY, "2027-12-31", holidays("2027-01-29"))[0];
  assert.deepEqual([e.due, e.suggested], ["2027-01-31", "2027-01-28"]);
});

/* ── leap years, year ends and ranges ── */

test("leap years and short months", () => {
  assert.equal(addMonths("2027-08-31", 6), "2028-02-29");
  assert.equal(addMonths("2026-08-31", 6), "2027-02-28");
  assert.equal(addMonths("2027-12-15", 1), "2028-01-15");
  assert.equal(addMonths("2027-01-15", -1), "2026-12-15");
  assert.equal(daysBetween("2028-02-01", "2028-03-01"), 29);
  assert.equal(dueFor("monthly-report", "February 2028", "2028-02-01").due, "2028-03-09");
  assert.equal(after("grievance", "2028-02-10").due, "2028-03-02");
  assert.equal(after("grievance", "2027-02-10").due, "2027-03-03");
});

test("events cross a year end correctly", () => {
  assert.equal(after("grievance", "2026-12-23").due, "2027-01-13");
  assert.equal(after("passive-breach", "2026-12-23").due, "2027-03-23");
});

test("today's own deadline is shown, yesterday's is not", () => {
  const first = (today: string) => list("complaints-on-website", today, "2027-03-01")[0].due;
  assert.equal(first("2027-01-07"), "2027-01-07");
  assert.equal(first("2027-01-08"), "2027-02-07");
});

test("one entry for each period, with no gaps or repeats", () => {
  assert.equal(list("monthly-report", "2027-01-01", "2027-12-31").length, 12);
  assert.equal(list("offsite-inspection-data", "2027-01-01", "2027-12-31").length, 4);
  const yearly = list("net-worth-certificate", "2027-04-01", "2028-03-31");
  assert.deepEqual(yearly.map((e) => e.covers), ["FY 2026-27"]);
});

test("entries are sorted and their keys are unique", () => {
  const all = datedEntries(ALL_ITEMS, TODAY, "2030-12-31", null);
  for (let i = 1; i < all.length; i++) assert.ok(all[i - 1].due <= all[i].due);
  assert.equal(new Set(all.map((e) => e.key)).size, all.length);
});

test("impossible dates are refused", () => {
  assert.throws(() => daysBetween("2027-02-30", "2027-03-01"), RangeError);
  assert.throws(() => deadlineAfter(item("grievance"), "", null), RangeError);
  assert.throws(() => datesFor(item("governance-report"), "today", "2027-01-01", null), RangeError);
});

test("the date in India is used, not the date in London", () => {
  assert.equal(dateInIndia(Date.parse("2026-12-23T18:29:59Z")), "2026-12-23");
  assert.equal(dateInIndia(Date.parse("2026-12-23T18:30:00Z")), "2026-12-24");
});

/* ── two readings: plan for the earlier one ── */

test("material change before 1 April 2027: only the 7 working day rule", () => {
  const r = after("material-change-current", "2027-03-31");
  assert.deepEqual([r.due, r.certainty, r.other], ["2027-04-09", null, null]);
  assert.equal(deadlineAfter(item("disclosure-document-change"), "2027-03-31", null).kind, "not-in-force");
});

test("material change from 1 April 2027: both readings, 7 working days shown first", () => {
  const r = after("disclosure-document-change", "2027-04-01");
  assert.equal(r.due, "2027-04-12");
  assert.equal(r.certainty, SAFER_LABEL);
  assert.equal(r.other?.due, "2027-04-16");
  assert.match(r.basis ?? "", /7 working days/);
  assert.match(r.other?.text ?? "", /15 calendar days/);
  assert.equal(deadlineAfter(item("material-change-current"), "2027-04-01", null).kind, "not-in-force");
});

test("if holidays push 7 working days past 15 calendar days, only those 15 days are named as the later date", () => {
  const closed = ["05", "06", "07", "08", "09", "12", "13"].map((d) => `2027-04-${d}`);
  const r = after("disclosure-document-change", "2027-04-01", holidays(...closed));
  assert.deepEqual([r.due, r.other?.due, r.holidays], ["2027-04-12", "2027-04-16", null]);
});

test("related-party details: 7 calendar days always wins, with 15 shown from April", () => {
  assert.equal(after("related-party-disclosure-update", "2027-03-01").other, null);
  const r = after("related-party-disclosure-update", "2027-05-03");
  assert.deepEqual([r.due, r.other?.due, r.certainty], ["2027-05-10", "2027-05-18", SAFER_LABEL]);
});

test("transition periods end on 31 March, with 1 April as the other reading", () => {
  for (const id of ["liquid-assets", "minimum-investment-old-clients"]) {
    const [e] = list(id);
    assert.deepEqual([e.due, e.other?.due, e.certainty], ["2028-03-31", "2028-04-01", SAFER_LABEL]);
  }
  const [limits] = list("old-investment-limits", TODAY, "2030-12-31");
  assert.deepEqual([limits.due, limits.suggested, limits.other?.due], ["2030-03-31", "2030-03-29", "2030-04-01"]);
});

test("the first yearly Disclosure Document filing is shown as the safer date", () => {
  const e = dueFor("disclosure-document-yearly", "FY 2026-27");
  assert.deepEqual([e.due, e.certainty], ["2027-09-30", SAFER_LABEL]);
  assert.match(e.other?.text ?? "", /30 September 2028/);
  assert.equal(dueFor("disclosure-document-yearly", "FY 2027-28").certainty, null);
});

/* ── other events ── */

test("advertisements: 3 working days, and only from 8 April 2027", () => {
  assert.equal(after("advertisement-code", "2027-04-09").due, "2027-04-14");
  assert.equal(deadlineAfter(item("advertisement-code"), "2027-04-07", null).kind, "not-in-force");
});

test("cyber events: report in 1 month, fix in 3, recheck in 5, incident in 6 hours", () => {
  assert.equal(after("cyber-vapt-report", "2027-05-31").due, "2027-06-30");
  assert.equal(after("cyber-audit-report", "2027-05-14").due, "2027-06-14");
  assert.equal(after("cyber-fix-findings", "2027-06-30").due, "2027-09-30");
  assert.equal(after("cyber-recheck", "2027-05-31").due, "2027-10-31");
  assert.deepEqual(deadlineAfter(item("cyber-incident"), TODAY, null), { kind: "hours", hours: 6 });
});

test("Rs 1,000 crore: 6 months from the end of the month", () => {
  assert.equal(after("automated-system", "2027-01-05").due, "2027-07-31");
  assert.equal(after("automated-system", "2027-01-31").due, "2027-07-31");
});

/* ── items without dates ── */

test("items with no day count get no invented date", () => {
  for (const i of ALL_ITEMS) {
    if (placeOf(i) === "dated") continue;
    assert.deepEqual(datesFor(i, TODAY, "2031-12-31", null).filter(() => i.status !== "Waiting for SEBI details"), [], i.id);
  }
  assert.equal(noDateText(item("quarterly-client-report"), TODAY), "No exact date given by SEBI");
  assert.equal(noDateText(item("client-accounts-audit"), TODAY), "No exact date given by SEBI");
  assert.equal(noDateText(item("cyber-self-certificate"), TODAY), "Date not confirmed");
});

test("every dated item produces at least one date, so none silently disappears", () => {
  for (const i of ALL_ITEMS.filter((x) => placeOf(x) === "dated")) {
    /* a one-time date that has just passed is still shown, under "Overdue" */
    assert.ok(datesFor(i, "2026-10-24", "2030-12-31", null).length > 0, i.id);
  }
});

/* ── firm answers ── */

/* "Do you run an AIF?" is the one question that counts as No until it is answered */
const isAif = (i: (typeof ALL_ITEMS)[number]) => i.appliesTo.decidedBy?.question === "runs-aif";

test("Not sure, or no answer, keeps every item visible", () => {
  const unsure = Object.fromEntries(FIRM_QUESTIONS.map((q) => [q.id, "not-sure" as const]));
  for (const i of ALL_ITEMS) {
    assert.equal(applies(i, {}), !isAif(i), i.id);
    assert.ok(applies(i, unsure), i.id);
    assert.equal(shownBecauseUnsure(i, {}), i.appliesTo.decidedBy !== null && !isAif(i), i.id);
    assert.equal(shownBecauseUnsure(i, unsure), i.appliesTo.decidedBy !== null && !i.appliesTo.decidedBy.sure, i.id);
  }
});

test("each answer to each question shows and hides exactly the items it decides", () => {
  for (const q of FIRM_QUESTIONS) {
    for (const o of q.options) {
      for (const i of ALL_ITEMS) {
        const d = i.appliesTo.decidedBy;
        const expected =
          d?.question !== q.id ? !isAif(i) : o.value === "not-sure" || (d.appliesWhen as readonly string[]).includes(o.value);
        assert.equal(applies(i, { [q.id]: o.value }), expected, `${q.id}=${o.value}: ${i.id}`);
      }
    }
  }
});

test("examples of what an answer hides", () => {
  assert.equal(applies(item("distributor-self-certification"), { "uses-distributors": "no" }), false);
  assert.equal(applies(item("monthly-client-fund-statement"), { "advisory-only": "yes" }), false);
  assert.equal(applies(item("offsite-inspection-data"), { "co-investment-only": "yes" }), false);
  assert.equal(applies(item("liquid-assets"), { "co-investment-only": "no" }), true);
});

test("asset bands: self-certificate up to 3,000, cyber audit above it", () => {
  const audit = (b: string) => applies(item("cyber-audit"), { "aum-band": b as "mid-size" });
  assert.deepEqual(["below-system-limit", "self-certification", "small-size", "mid-size"].map(audit), [false, false, true, true]);
});

test("firms below Rs 1,000 crore, or unsure, are warned about crossing it", () => {
  const warnings = (a: FirmAnswers) => FIRM_QUESTIONS.flatMap((q) => warningsFor(ALL_ITEMS, q.id, a));
  assert.deepEqual(warnings({ "aum-band": "below-system-limit" }), [
    "Watch your month-end assets. Once discretionary and non-discretionary assets reach Rs 1,000 crore, you have 6 months from the end of that month to install an automated order system.",
  ]);
  assert.equal(warnings({}).length, 1);
  assert.deepEqual(warnings({ "aum-band": "self-certification" }), []);
});

test("asset bands show SEBI's own limits", () => {
  const bands = FIRM_QUESTIONS.find((q) => q.id === "aum-band")!.options.map((o) => o.label);
  assert.deepEqual(bands, ["Below 1,000", "1,000 to 3,000", "Above 3,000, below 10,000", "10,000 and above", "Not sure"]);
});

/* ── old and new versions of one rule ── */

test("the version of a rule is picked by the date it happened", () => {
  const on = (day: string) => {
    const used = versionOn(ALL_ITEMS, item("disclosure-document-change"), day);
    assert.equal(versionOn(ALL_ITEMS, item("material-change-current"), day), used, "the same from either row");
    const d = deadlineAfter(used, day, null);
    return [used.id, d.kind === "date" ? d.due : d.kind];
  };
  /* 7 working days from Wednesday 31 March is Friday 9 April */
  assert.deepEqual(on("2027-03-31"), ["material-change-current", "2027-04-09"]);
  /* from Thursday 1 April: 7 working days is Monday 12 April, 15 calendar days is 16 April */
  assert.deepEqual(on("2027-04-01"), ["disclosure-document-change", "2027-04-12"]);
  assert.equal(item("material-change-current").endsOn, "2027-03-31");
});
