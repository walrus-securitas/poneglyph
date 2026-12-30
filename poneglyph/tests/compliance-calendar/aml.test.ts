/* Money laundering. Expected dates were worked out by hand from paragraph 74 of
   SEBI's Master Circular of 6 June 2024 and rule 8 of the government's rules. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { datesFor, deadlineAfter, placeOf } from "@/lib/compliance-calendar/engine";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { buildView, withinText } from "@/lib/compliance-calendar/view";

const TODAY = "2026-12-23";
const item = (id: string) => {
  const found = ALL_ITEMS.find((i) => i.id === id);
  assert.ok(found, `no item ${id}`);
  return found;
};
const after = (id: string, date: string) => {
  const r = deadlineAfter(item(id), date, null);
  assert.equal(r.kind, "date", `${id} on ${date}`);
  return r as Extract<typeof r, { kind: "date" }>;
};

test("cash and non-profit reports: by the 15th of the next month", () => {
  for (const id of ["aml-monthly-reports", "aml-other-reports"]) {
    const year = datesFor(item(id), TODAY, "2027-12-23", null);
    assert.deepEqual(year.slice(0, 2).map((e) => [e.covers, e.due, e.suggested]), [
      ["December 2026", "2027-01-15", null],
      ["January 2027", "2027-02-15", null],
    ], id);
    const july = year.find((e) => e.covers === "July 2027")!;
    assert.deepEqual([july.due, july.suggested], ["2027-08-15", "2027-08-13"], id); // 15 August 2027 is a Sunday
  }
});

test("suspicious transaction: 7 calendar days after the firm concludes it is suspicious", () => {
  assert.equal(after("aml-suspicious-report", "2027-01-04").due, "2027-01-11");
  const saturday = after("aml-suspicious-report", "2027-01-02");
  assert.deepEqual([saturday.due, saturday.suggested], ["2027-01-09", "2027-01-08"]);
  assert.equal(withinText(item("aml-suspicious-report")), "Within 7 days");
});

test("all three reports say they are needed only if there were such transactions", () => {
  for (const id of ["aml-monthly-reports", "aml-other-reports", "aml-suspicious-report"]) {
    assert.match(item(id).onlyIf ?? "", /^Only if there were such transactions/, id);
  }
  /* SEBI's "no nil report" covers cash, non-profit and suspicious reports only */
  assert.match(item("aml-monthly-reports").onlyIf!, /no nil report/i);
  assert.doesNotMatch(item("aml-other-reports").onlyIf!, /nil/i);
});

test("the count at the top separates deadlines that depend on such transactions", () => {
  const v = buildView(ALL_ITEMS, {}, TODAY, null);
  /* 15 January and 15 February, two rows each */
  assert.deepEqual([v.deadlineCount, v.conditionalCount], [11, 4]);
});

test("forged notes and cross-border transfers need an officer's decision", () => {
  assert.equal(item("aml-other-reports").status, "Needs officer decision");
  assert.equal(item("aml-monthly-reports").status, "Checked against official text");
});

test("a match with a frozen-assets list: 24 hours, as the government's memo says", () => {
  const r = deadlineAfter(item("aml-sanctions-match"), TODAY, null);
  assert.deepEqual(r, { kind: "hours", hours: 24 });
});

test("frozen by mistake: send the application on within 2 working days", () => {
  assert.equal(after("aml-unfreeze", "2027-01-07").due, "2027-01-11"); // Thu: Fri 8, Mon 11
});

test("money-laundering duties with no day count get no invented date", () => {
  for (const id of ["aml-officers", "aml-policy", "aml-client-checks", "aml-risk-assessment", "aml-monitoring", "aml-sanctions-check", "aml-records", "aml-training"]) {
    assert.equal(placeOf(item(id)), "no-exact-date", id);
  }
});
