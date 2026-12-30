/* Duties from the Master Circular and the 2020 and 2026 Regulations on client
   money, fees, investments and changes of control. Expected dates and limits
   are copied by hand from the documents. 4 January 2027 is a Monday. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DOCUMENTS } from "@/lib/compliance-calendar/documents";
import { deadlineAfter } from "@/lib/compliance-calendar/engine";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { expand, REGISTER } from "@/lib/compliance-calendar/paragraphs";
import type { SourceId } from "@/lib/compliance-calendar/sources";

const item = (id: string) => {
  const found = ALL_ITEMS.find((i) => i.id === id);
  assert.ok(found, `no item ${id}`);
  return found;
};
const after = (id: string, day: string) => {
  const e = deadlineAfter(item(id), day, null);
  assert.equal(e.kind, "date", `${id} on ${day}`);
  return e.kind === "date" ? e.due : null;
};
const all = (id: string) => JSON.stringify(item(id));
const cites = (id: string) => item(id).sources.map((s) => s.doc);
const mark = (doc: SourceId, para: string) => {
  const r = REGISTER.find((x) => x.doc === doc);
  assert.ok(r, `${doc} has no marks`);
  const m = r.marks.find((x) => expand(x.paras).includes(para));
  assert.ok(m, `${doc} ${para} has no mark`);
  return m;
};

test("change in control: fresh registration 6 months after approval, court case 3 months and 15 days", () => {
  assert.equal(after("control-registration", "2027-01-04"), "2027-07-04");
  assert.equal(after("control-court-first", "2027-01-04"), "2027-04-04");
  assert.equal(after("control-court-order", "2027-01-04"), "2027-01-19");
  assert.match(all("control-registration"), /30 calendar days/);
  assert.equal(item("control-approval").period.kind, "ongoing");
  assert.deepEqual(cites("control-approval").sort(), ["MC-2025", "REG-2020", "REG-2026"]);
});

test("Investor Charter times are clear working days: 7 to open an account, 10 for a nominee, 3 for the rest", () => {
  assert.equal(after("account-opening", "2027-01-04"), "2027-01-13");
  assert.equal(after("nominee-change", "2027-01-04"), "2027-01-18");
  assert.equal(after("agreement-copy", "2027-01-04"), "2027-01-07");
  assert.equal(after("account-details", "2027-01-04"), "2027-01-07");
  assert.match(item("account-opening").duty, /14 working days/); // non-individuals and non-residents
});

test("fee limits: 0.5% operating costs, 20% through associates, no upfront fee", () => {
  assert.match(item("fee-limits").duty, /0\.5%/);
  assert.match(item("fee-limits").duty, /20%/);
  assert.match(item("fee-limits").duty, /upfront/i);
  assert.match(all("fee-limits"), /high water mark/i);
});

test("exit load: at most 3%, 2% and 1% in the first three years, then none", () => {
  assert.match(item("exit-load").duty, /3%.*2%.*1%/);
});

test("related-party limits: 15% in one, 25% in several, 30% in all, with consent first", () => {
  for (const n of [/15%/, /25%/, /30%/, /consent/i]) assert.match(all("related-party-limits"), n);
  assert.match(all("related-party-limits"), /alert/i);
});

test("credit ratings: nothing below investment grade, and up to 10% unlisted unrated for non-discretionary", () => {
  assert.match(item("credit-ratings").duty, /below investment grade/i);
  assert.match(item("credit-ratings").duty, /10%/);
});

test("the smallest investment is Rs 50 lakh", () => {
  assert.match(all("minimum-investment"), /50 lakh/);
});

test("rules in both Regulations are one duty, with both sources, and say they may change on 1 April 2027", () => {
  for (const id of [
    "control-approval", "firm-details-changed", "co-investment", "offshore-funds", "sebi-information", "books-and-records",
    "website-content", "before-client-signs", "distributor-pay", "minimum-investment", "client-money-separate", "investment-rules",
    "order-allocation", "related-party-limits", "credit-ratings", "performance-figures", "fee-limits", "client-leaves",
    "client-access", "money-at-once", "public-advice",
  ]) {
    assert.ok(cites(id).includes("REG-2020") && cites(id).includes("REG-2026"), id);
    assert.equal(item(id).mayChangeFrom, "2027-04-01", id);
  }
});

test("standing duties from the Master Circular are on the page", () => {
  for (const id of ["registration-number", "impersonators", "direct-joining", "derivatives", "commodity-derivatives", "valuation", "strategy-benchmark"]) {
    assert.ok(cites(id).includes("MC-2025"), id);
  }
  assert.match(all("commodity-derivatives"), /custodian/i);
  assert.match(all("strategy-benchmark"), /exit/i);
});

test("from 1 April 2027 investment work must be done inside India", () => {
  assert.equal(item("work-inside-india").startsOn, "2027-04-01");
  assert.deepEqual(cites("work-inside-india"), ["REG-2026"]);
});

test("every paragraph of the Master Circular and both Regulations is marked", () => {
  assert.equal(mark("MC-2025", "1.5.1.5.4").mark, "Event-based duty");
  assert.equal(mark("MC-2025", "5.2.1.2").mark, "Duty with deadline");
  assert.equal(mark("MC-2025", "6.1.4.1.1").mark, "Duty without deadline");
  assert.equal(mark("MC-2025", "1.1.2").mark, "Not a duty");
  assert.match(mark("MC-2025", "3.7.1").excludes ?? "", /co-investment/i);
  assert.equal(mark("REG-2020", "24(7)").mark, "Duty without deadline");
  assert.equal(mark("REG-2020", "34A(1)").mark, "Event-based duty");
  assert.equal(mark("REG-2026", "16(12)").mark, "Duty without deadline");
  assert.equal(mark("REG-2026", "16(5)").mark, "Duty with deadline");
  assert.match(mark("REG-2026", "13").excludes ?? "", /co-investment/i);
});

test("the Master Circular, the 2020 Regulations and the APMI notes that go with them are read in full", () => {
  for (const id of [
    "sebi-95347", "sebi-96560", "apmi-051", "apmi-058", "apmi-049", "apmi-083", "apmi-084", "apmi-092", "apmi-095",
    "apmi-097", "apmi-098", "apmi-099", "apmi-109", "apmi-110",
  ]) assert.equal(DOCUMENTS.find((d) => d.id === id)?.read, "In full", id);
});
