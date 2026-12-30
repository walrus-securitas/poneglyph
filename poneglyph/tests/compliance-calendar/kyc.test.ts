/* Expected dates were worked out by hand from the circulars, weekends only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { datesFor, deadlineAfter, placeOf } from "@/lib/compliance-calendar/engine";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { EXPECTED, SAFER_LABEL, type WorkingCalendar } from "@/lib/compliance-calendar/types";
import { withinText } from "@/lib/compliance-calendar/view";

const item = (id: string) => {
  const found = ALL_ITEMS.find((i) => i.id === id);
  assert.ok(found, `no item ${id}`);
  return found;
};
const after = (id: string, date: string, cal: WorkingCalendar | null = null) => {
  const r = deadlineAfter(item(id), date, cal);
  assert.equal(r.kind, "date", `${id} on ${date}`);
  return r as Extract<typeof r, { kind: "date" }>;
};

test("KYC completed: upload to the KRA within 3 working days", () => {
  assert.equal(after("kyc-upload-kra", "2027-01-01").due, "2027-01-06"); // Fri: 4, 5, 6 Jan
  assert.equal(after("kyc-upload-kra", "2026-12-23").due, "2026-12-28"); // Wed: 24, 25, 28 Dec
});

test("account closed: tell the KRA within 5 working days, from 24 December 2026", () => {
  assert.equal(after("kyc-account-closed", "2026-12-24").due, "2026-12-31"); // 25, 28, 29, 30, 31
  assert.equal(deadlineAfter(item("kyc-account-closed"), "2026-12-23", null).kind, "not-in-force");
});

test("KYC downloaded, no account: wait 21 working days, then 5 more", () => {
  const r = after("kyc-not-opened", "2026-12-24");
  assert.deepEqual([r.waitEnds, r.due], ["2027-01-22", "2027-01-29"]);
  assert.equal(r.holidaysChecked, false);
  assert.equal(deadlineAfter(item("kyc-not-opened"), "2026-12-23", null).kind, "not-in-force");
  assert.equal(withinText(item("kyc-not-opened")), "Wait 21 working days, then 5 working days");
});

test("one holiday: the wait ends later, and the deadline shown stays the earlier one", () => {
  const cal = { label: "test", from: "2026-12-01", to: "2027-12-31", holidays: [{ date: "2026-12-25", name: "test" }] };
  const r = after("kyc-not-opened", "2026-12-24", cal);
  assert.deepEqual([r.waitEnds, r.due, r.holidays?.due, r.holidaysChecked], ["2027-01-25", "2027-01-29", "2027-02-01", true]);
});

test("other events have no wait", () => {
  assert.equal(after("kyc-account-closed", "2026-12-24").waitEnds, null);
});

test("clean-up of old records: both readings, 24 February 2027 shown first", () => {
  const [e] = datesFor(item("kyc-clean-up"), "2026-12-23", "2027-12-31", null);
  assert.deepEqual([e.due, e.other?.due, e.certainty], ["2027-02-24", "2027-02-25", SAFER_LABEL]);
});

test("temporary address proof: the client has three months", () => {
  const r = after("kyc-address-proof", "2026-11-30");
  assert.deepEqual([r.due, r.suggested], ["2027-02-28", "2027-02-26"]); // 28 February 2027 is a Sunday
});

test("central registry upload: 10 days, by the firm or through its KRA", () => {
  assert.equal(after("kyc-ckycr", "2027-01-04").due, "2027-01-14");
  assert.equal(item("kyc-ckycr").status, "Checked against official text"); // S.O. 4697(E) counts either route
});

test("start dates come from the circulars", () => {
  assert.equal(item("kyc-outside-india").startsOn, "2026-12-03");
  for (const id of ["kyc-process-changes", "kyc-account-closed", "kyc-not-opened"]) assert.equal(item(id).startsOn, "2026-12-24", id);
  assert.equal(item("kyc-upload-kra").startsOn, null); // the 3 days were already in the 2023 Master Circular
});

test("KYC duties with no day count get no invented date", () => {
  for (const id of ["kyc-checks", "kyc-online", "kyc-records", "kyc-ongoing", "kyc-yearly-documents", "kyc-outside-india", "kyc-process-changes"]) {
    assert.equal(placeOf(item(id)), "no-exact-date", id);
  }
});

/* paragraph 7 of the circular: KRAs publish a procedure within 30 days of 25 November 2026 */
test("the KRAs' procedure is shown as expected, not found yet, with the day we last checked", () => {
  for (const id of ["kyc-account-closed", "kyc-not-opened", "kyc-clean-up"]) {
    const f = ALL_ITEMS.find((i) => i.id === id)!.filing!.find((x) => x.kind === "expected");
    assert.ok(f?.kind === "expected", id);
    assert.match(f.text, /within 30 days of 25 November 2026\. That time is over/);
    assert.equal(f.lastChecked, "24 December 2026"); // CAMS KRA and NDML opened again that day
  }
  assert.equal(EXPECTED, "Expected, not found yet");
});
