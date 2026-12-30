/* Disputes, staff, insider trading and other standing duties. Expected dates
   are worked out by hand from the circulars, on weekdays only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { deadlineAfter } from "@/lib/compliance-calendar/engine";
import { DOCUMENTS } from "@/lib/compliance-calendar/documents";
import { FACTS } from "@/lib/compliance-calendar/facts";
import { ALL_ITEMS, TOPICS } from "@/lib/compliance-calendar/items";
import { OPEN_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import { expand, REGISTER } from "@/lib/compliance-calendar/paragraphs";
import type { SourceId } from "@/lib/compliance-calendar/sources";

const item = (id: string) => {
  const found = ALL_ITEMS.find((i) => i.id === id);
  assert.ok(found, `no item ${id}`);
  return found;
};
const due = (id: string, day: string) => {
  const e = deadlineAfter(item(id), day, null);
  assert.equal(e.kind, "date", `${id} on ${day}`);
  return e.kind === "date" ? e : null;
};
const after = (id: string, day: string) => due(id, day)!.due;
const all = (id: string) => JSON.stringify(item(id));
const cites = (id: string) => item(id).sources.map((s) => s.doc);
const mark = (doc: SourceId, para: string) => REGISTER.find((r) => r.doc === doc)!.marks.find((m) => expand(m.paras).includes(para))!;

test("a client starts arbitration: deposit in 10 days, but the fee paragraph says 7, so plan for 7", () => {
  const e = due("dispute-client-arbitration", "2027-01-04")!;
  assert.equal(e.due, "2027-01-11"); // the earlier reading
  assert.ok(JSON.stringify(e).includes("2027-01-14"), "the 10-day reading is shown too");
  assert.equal(item("dispute-client-arbitration").status, "Needs officer decision");
  assert.match(all("dispute-client-arbitration"), /100%/);
});

test("the firm wants arbitration: 10 days to say so, then 5 more to deposit", () => {
  assert.equal(after("dispute-firm-arbitration", "2027-01-04"), "2027-01-14");
  assert.match(item("dispute-firm-arbitration").duty, /5 days/);
});

test("an arbitral award: 7 calendar days to say you will challenge, 15 to pay", () => {
  assert.equal(after("award-challenge", "2027-01-04"), "2027-01-11");
  assert.equal(after("award-pay", "2027-01-04"), "2027-01-19");
  assert.match(all("award-challenge"), /3 months/);
});

test("the dispute portal is a standing duty, with 15 calendar days' notice before the firm starts a dispute", () => {
  assert.equal(item("dispute-portal").period.kind, "ongoing");
  assert.match(all("dispute-portal"), /15 calendar days/);
  assert.match(all("dispute-portal"), /smartodr\.in/);
});

test("insider trading: outside information goes in the database within 2 calendar days, kept 8 years", () => {
  assert.equal(after("insider-database", "2027-01-08"), "2027-01-10"); // Friday to Sunday
  assert.match(all("insider-database"), /8 years/);
  assert.equal(item("insider-yearly").period.kind, "repeats");
  assert.match(all("insider-code"), /6 months/);
  assert.match(all("insider-code"), /7 trading days/);
  assert.deepEqual(cites("insider-breach"), ["INSIDER-REGS", "SURVEILLANCE-2026"]);
});

test("a new fund manager or distributor has one year to pass the NISM exam", () => {
  assert.equal(after("nism-manager", "2027-01-04"), "2028-01-04");
  assert.equal(after("nism-distributor", "2027-01-04"), "2028-01-04");
  assert.match(all("nism-manager"), /3 years/);
  for (const id of ["nism-distributor", "distributor-lapsed", "distributor-registration"]) assert.equal(item(id).appliesTo.decidedBy?.question, "uses-distributors", id);
});

test("a distributor's certificate lapses: 12 months to regain it, then the commission is lost", () => {
  assert.equal(after("distributor-lapsed", "2027-01-04"), "2028-01-04");
  assert.match(all("distributor-lapsed"), /3 (reminders|notices)/);
});

test("a client leaves: securities in 15 days, money in 45, and an officer question because APMI calls them best practices", () => {
  assert.equal(after("payout-securities", "2027-01-04"), "2027-01-19");
  assert.equal(after("payout-money", "2027-01-04"), "2027-02-18");
  for (const id of ["payout-securities", "payout-money"]) {
    assert.equal(item(id).status, "Needs officer decision", id);
    const q = OPEN_QUESTIONS.find((x) => item(id).openQuestions!.includes(x.number))!;
    assert.match(q.question, /best practices/);
  }
});

test("an APMI best practice is never called a SEBI requirement", () => {
  for (const id of ["payout-securities", "payout-money", "distributor-lapsed", "distributor-change", "third-party-money"]) {
    assert.equal(item(id).label, "APMI best practice", id);
    assert.doesNotMatch(all(id), /Required by SEBI/, id);
  }
  assert.equal(after("distributor-change", "2027-01-04"), "2027-01-11");
});

test("standing duties on outsourcing, conflicts, market news, fraud, claims and UPI are on the page", () => {
  for (const id of ["outsourcing", "conflicts-of-interest", "market-news", "fair-dealing", "advert-claims", "upi-id", "price-data", "accessibility-everyday", "cyber-ai-advisory"]) {
    assert.equal(item(id).period.kind, "ongoing", id);
    assert.equal(item(id).label, "Required by SEBI", id);
  }
  assert.match(item("outsourcing").duty, /investment/i);
  assert.match(all("price-data"), /30 days/);
  assert.match(all("upi-id"), /pms/);
});

test("rules in two documents are one duty with both sources", () => {
  assert.deepEqual(cites("association-limits"), ["INTERMEDIARIES-REGS", "ASSOCIATION-2025"]);
  assert.ok(cites("registration-fee").includes("GST-2022"));
  assert.match(item("registration-fee").duty, /18%/);
  assert.deepEqual(FACTS["gst-on-fees"].value, { kind: "percent", percent: 18 });
});

test("a rule for other firms is marked with the exclusion", () => {
  assert.match(mark("ODR-2023", "Schedule B").excludes ?? "", /portfolio managers/i);
  assert.equal(mark("ODR-2023", "24").mark, "Event-based duty");
  assert.equal(mark("SURVEILLANCE-2026", "2.3.5").mark, "Duty without deadline");
  assert.equal(mark("INSIDER-REGS", "Schedule C 12").mark, "Duty without deadline"); // yearly, but SEBI gives no last day
  assert.equal(mark("OUTSOURCING-2011", "5").mark, "Duty without deadline");
});

test("these documents are read in full", () => {
  const ids = ["sebi-80236", "sebi-91356", "sebi-101293", "sebi-92672", "sebi-98694", "sebi-101473", "sebi-105491", "sebi-105146", "sebi-52517", "sebi-52516", "sebi-21752", "sebi-25256",
    "sebi-94535", "sebi-95745", "sebi-96353", "sebi-98238", "sebi-101270", "sebi-90401", "sebi-60880", "sebi-96447", "sebi-62248", "sebi-49537",
    "apmi-054", "apmi-060", "apmi-061", "apmi-062", "apmi-102", "apmi-103", "apmi-093", "apmi-094", "apmi-096", "apmi-180", "apmi-192", "apmi-193"];
  for (const id of ids) {
    const d = DOCUMENTS.find((x) => x.id === id)!;
    assert.equal(d.read, "In full", id);
    assert.ok(d.verdict, id);
    assert.equal(d.pending, undefined, id);
  }
  assert.ok(TOPICS.some((t) => t.title === "Staff, conduct and outside firms"));
});
