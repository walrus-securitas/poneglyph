/* Duties found or corrected in the gap check of 24 December 2026. Expected
   answers were worked out by hand from the documents named in each test. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { datesFor, deadlineAfter } from "@/lib/compliance-calendar/engine";
import { FACTS } from "@/lib/compliance-calendar/facts";
import { DOCUMENTS } from "@/lib/compliance-calendar/documents";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { OPEN_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import { SOURCES, type SourceId } from "@/lib/compliance-calendar/sources";
import { SAFER_LABEL } from "@/lib/compliance-calendar/types";
import { buildView } from "@/lib/compliance-calendar/view";

const TODAY = "2026-12-24";
const item = (id: string) => {
  const found = ALL_ITEMS.find((i) => i.id === id);
  assert.ok(found, `no item ${id}`);
  return found;
};
const quotes = (id: string, doc: SourceId) => item(id).sources.filter((s) => s.doc === doc).map((s) => `${s.paragraph}: ${s.quote}`).join(" ");
const words = (id: string) => JSON.stringify([item(id).duty, item(id).steps, item(id).notes, item(id).filing]);
const after = (id: string, day: string) => {
  const d = deadlineAfter(item(id), day, null);
  assert.equal(d.kind, "date", id);
  return d.kind === "date" ? d.due : "";
};
const asked = (id: string) => OPEN_QUESTIONS.filter((q) => item(id).openQuestions?.includes(q.number));

/* SEBI's later answer to point 6: "No. Individual client consent is not
   required. However, exit option is to be given to all the clients". Points 4
   and 5: "Yes. But with a disclaimer". */
test("transfer of the business: SEBI's later answer replaces the earlier one", () => {
  assert.match(quotes("transfer-approval", "TRANSFER-NOTE-2"), /Individual client consent is not required/);
  assert.doesNotMatch(item("transfer-approval").duty, /Get each client's consent/);
  assert.match(item("transfer-approval").duty, /exit/);
  assert.match(words("transfer-approval"), /disclaimer/);
  assert.doesNotMatch(words("transfer-approval"), /may not show the old firm/);
  assert.match(words("transfer-approval"), /fresh/i);
  /* the earlier answer is still named, as the one that changed */
  assert.match(words("transfer-approval"), /earlier/i);
});

/* S.O. 4697(E): "KYC information uploaded by a reporting entity with the KRA and
   subsequently uploaded by the KRA on the CKYCRR shall be deemed to be an upload
   by the reporting entity". The ten days of rule 9(1-A) stay. */
test("central KYC registry: an upload through the KRA counts, so question 19 is answered", () => {
  assert.match(quotes("kyc-ckycr", "SO-4697"), /shall be deemed to be an upload by the reporting entity/);
  assert.equal(after("kyc-ckycr", "2027-01-04"), "2027-01-14");
  assert.equal(item("kyc-ckycr").status, "Checked against official text");
  assert.ok(!OPEN_QUESTIONS.some((q) => q.number === 19));
  assert.doesNotMatch(words("kyc-ckycr"), /could not open/);
  assert.equal(SOURCES["SO-4697"].readFrom, "official Gazette site");
  assert.equal(SOURCES["SO-4697"].issuedOn, "2025-10-16");
});

/* CAMS KRA asked for the move "on or before December 20, 2026". On 22 December
   the registry put off the go-live: "Revised date ... shall be communicated". */
test("new central registry: overdue by the KRA's date, and the page says the start was put off", () => {
  const i = item("kyc-new-registry");
  const v = buildView(ALL_ITEMS, {}, TODAY, null);
  assert.equal(v.overdue.find((e) => e.item === i)?.due, "2026-12-20");
  assert.equal(i.label, "Our suggestion");
  assert.equal(i.status, "Needs officer decision");
  assert.match(quotes("kyc-new-registry", "CKYCRR-DEC-2026"), /scheduled on 31\/12\/2026 is deferred/);
  assert.match(words("kyc-new-registry"), /22 December 2026/);
  assert.equal(asked("kyc-new-registry").length, 1);
  /* the KRA's letter gives the date, but no duty rests on it */
  assert.ok(SOURCES[FACTS["registry-move-by"].source.doc].howOnly);
  assert.ok(!i.sources.some((s) => SOURCES[s.doc].howOnly));
});

/* Income-tax Rules 2026, rule 159: Table Sl. 5 names the portfolio manager,
   above Rs 100000 a transaction, for securities other than shares. */
test("PAN on trades in securities other than shares", () => {
  const i = item("pan-on-trades");
  assert.equal(i.label, "Required by law");
  assert.deepEqual(FACTS["pan-trade-above"].value, { kind: "money", rupees: 100_000 });
  assert.match(i.duty, /Rs 1 lakh/);
  assert.match(i.duty, /other than shares/);
  assert.match(quotes("pan-on-trades", "IT-RULES-2026"), /after verification, has been duly and correctly mentioned/);
});

/* Rule 274(7): "furnish such report on or before the specified date in Form No.
   172". Section 173(d): that is one month before the return is due. A company's
   return is due by 31 October, so 30 September. The tax year 2026-27 is the
   first one under the new Act. The year before it ended one day before the new
   rules began, so its date is shown but marked as not certain. */
test("offshore funds: the accountant's report goes to the tax department, one month before the return", () => {
  const i = item("offshore-fund-report");
  assert.match(quotes("offshore-fund-report", "IT-RULES-2026"), /on or before the specified date in Form No\. 172/);
  assert.match(quotes("offshore-fund-report", "IT-ACT-2025"), /one month before the due date/);
  assert.deepEqual(datesFor(i, "2026-04-01", "2028-12-31", null).map((e) => [e.due, e.certainty === SAFER_LABEL]), [["2026-09-30", true], ["2027-09-30", false], ["2028-09-30", false]]);
  assert.match(i.duty, /31 October/);
  assert.deepEqual(i.appliesTo.decidedBy, { question: "eligible-fund-manager", appliesWhen: ["yes"] });
  assert.equal(asked("offshore-fund-report").length, 1);
});

/* APMI's infrastructure list, points g and j. Both start dates (1 April and
   1 October 2025) have gone by, so it applies whatever the firm's size. */
test("dealing room: cameras and logs, labelled as APMI's and not as SEBI's", () => {
  const i = item("dealing-room-records");
  assert.equal(i.label, "APMI best practice");
  assert.deepEqual(FACTS["camera-years"].value, { kind: "period", amount: 3, unit: "years" });
  assert.deepEqual(FACTS["dealing-log-years"].value, { kind: "period", amount: 8, unit: "years" });
  assert.match(i.duty, /3 (financial )?years/);
  assert.match(i.duty, /8 years/);
  assert.ok(asked("dealing-room-records").some((q) => /best practices/.test(q.question)));
});

/* APMI's SOP: 30 days to leave free, then 7 working days "from the end date of
   exit without load". From Monday 1 February 2027 that is Wednesday the 10th. */
test("change of benchmark: SEBI within 7 working days after the free exit ends, then APMI", () => {
  const i = item("benchmark-change");
  assert.equal(after("benchmark-change", "2027-02-01"), "2027-02-10");
  assert.deepEqual(FACTS["benchmark-exit"].value, { kind: "period", amount: 30, unit: "days" });
  assert.match(words("benchmark-change"), /30 days/);
  assert.match(words("benchmark-change"), /pmsdisclosure@sebi\.gov\.in/);
  assert.equal(i.label, "APMI best practice");
});

/* Home Ministry order of 2 February 2021, 11.2: "within two working days" */
test("frozen by mistake: the terrorism order has the same two working days", () => {
  assert.match(quotes("aml-unfreeze", "UAPA-ORDER-2021"), /within two working days/);
  assert.match(item("aml-unfreeze").duty, /terroris/);
  /* Thursday 7 January 2027 plus two working days */
  assert.equal(after("aml-unfreeze", "2027-01-07"), "2027-01-11");
});

/* The same order, 5.1(i): "run a check on the given parameters on a daily basis".
   SEBI's circular says "on a regular basis". */
test("frozen-assets lists: check every day, as the Home Ministry's order says", () => {
  assert.match(quotes("aml-sanctions-check", "UAPA-ORDER-2021"), /on a daily basis/);
  assert.match(words("aml-sanctions-check"), /every day/i);
  assert.deepEqual(asked("aml-sanctions-check"), [], "the order answers it");
});

test("a match on a list: the terrorism order was read, and the page no longer says otherwise", () => {
  assert.match(quotes("aml-sanctions-match", "UAPA-ORDER-2021"), /shall immediately inform full particulars/);
  assert.doesNotMatch(words("aml-sanctions-match"), /did not read/);
  /* the State's nodal officer, the regulator and FIU-IND each get a copy (5.1(iii)) */
  assert.match(words("aml-sanctions-match"), /FIU-IND/);
});

/* APMI's list of SEBI's addresses, 8 December 2023 */
test("filing places that were unknown: SEBI's two addresses for portfolio managers", () => {
  assert.ok(SOURCES["SEBI-MAIL-2023"].howOnly);
  for (const id of ["material-change-current", "disclosure-document-change"]) assert.match(JSON.stringify(item(id).filing), /pmsdisclosure@sebi\.gov\.in/, id);
  assert.match(JSON.stringify(item("monthly-report").filing), /pmsapplication@sebi\.gov\.in/);
});

test("APMI's monthly upload is named, with the client break-up, and no duty found is left out of the calendar", () => {
  /* APMI's two guides: "Utilities", then "Upload - IA Monthly Performance Report", "Upload - IA Monthly Turnover Report" and "Monthly Client Breakup Utility" */
  const monthly = item("monthly-report");
  const apmi = (monthly.filing ?? []).filter((f) => f.kind === "named" && ["APMI-MONTHLY-GUIDE", "APMI-BREAKUP-GUIDE"].includes(f.source.doc));
  assert.equal(apmi.length, 2);
  assert.ok((monthly.filing ?? []).every((f) => f.kind !== "not-confirmed"));
  assert.ok(monthly.steps.some((s) => /client break-?up/i.test(s.action) && s.label === "Our suggestion"));
  assert.deepEqual(DOCUMENTS.filter((d) => d.pending).map((d) => d.id), []);
});

test("the new registry: a firm that finished the test tasks is told that it loses the old system", () => {
  assert.match(quotes("kyc-new-registry", "CKYCRR-RUN-2026"), /will not have access to CKYCRR 1\.0/);
  assert.match(words("kyc-new-registry"), /cannot open the old one/);
  assert.match(words("kyc-new-registry"), /30 days/);
});

test("grey market premiums: SEBI's advisory of December 2026 names every registered intermediary", () => {
  assert.match(quotes("grey-market-premium", "GMP-2026"), /Not to publish or disseminate, directly or indirectly, GMP/);
  assert.match(words("grey-market-premium"), /staff, agents and distributors/i);
  assert.deepEqual(asked("grey-market-premium").map((q) => q.number), [33]);
  assert.match(OPEN_QUESTIONS.find((q) => q.number === 33)!.question, /16 December 2026/);
});

test("asking SEBI: only a written answer counts, with the way to ask for one", () => {
  assert.match(quotes("sebi-written-answers", "WRITTEN-2024"), /only upon receipt of explicit written approval/);
  /* scheme of 2025: 8(c) Rs 50,000; 9: 60 days; 16: not binding on SEBI */
  assert.match(words("sebi-written-answers"), /Rs 50,000/);
  assert.match(words("sebi-written-answers"), /60 days/);
  assert.match(words("sebi-written-answers"), /does not bind SEBI/);
});
