/* Complaints, clients and changes at the firm. Expected dates are worked out by
   hand from the circulars, on weekdays only (no holiday list is passed in). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { deadlineAfter } from "@/lib/compliance-calendar/engine";
import { DOCUMENTS } from "@/lib/compliance-calendar/documents";
import { ALL_ITEMS, TOPICS } from "@/lib/compliance-calendar/items";
import { OPEN_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import { expand, REGISTER } from "@/lib/compliance-calendar/paragraphs";
import type { SourceId } from "@/lib/compliance-calendar/sources";
import { buildView } from "@/lib/compliance-calendar/view";

const TODAY = "2026-12-23";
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
const cites = (id: string) => item(id).sources.map((s) => s.doc);
const marks = (doc: SourceId, para: string) => REGISTER.find((r) => r.doc === doc)!.marks.find((m) => expand(m.paras).includes(para))!;

test("a complaint sent through SCORES has the same 21 calendar days, so it is one duty with every source", () => {
  assert.equal(after("grievance", "2026-12-23"), "2027-01-13");
  assert.deepEqual(cites("grievance"), ["REG-2020", "REG-2026", "SCORES-2023", "MC-2025"]);
  assert.match(item("grievance").steps.at(-1)!.action, /Action Taken Report/);
  assert.equal(ALL_ITEMS.filter((i) => i.sources.some((s) => s.doc === "SCORES-2023" && s.paragraph.includes("1.2"))).length, 1);
});

test("a SCORES review has no fixed date: APMI or SEBI sets it", () => {
  assert.equal(item("scores-review").period.kind, "not-known");
  assert.match(item("scores-review").duty, /APMI/);
});

test("death of a client: the next working day, then 5 days to write to the family", () => {
  assert.equal(after("death-certificate", "2027-01-08"), "2027-01-11"); // Friday to Monday
  assert.equal(after("death-no-certificate", "2027-01-05"), "2027-01-06");
  assert.equal(after("death-transmission", "2027-01-04"), "2027-01-09"); // a Saturday: SEBI says only "days"
  assert.match(item("death-certificate").duty, /same day/i);
  assert.match(item("death-on-hold").duty, /7 years/);
});

test("transfer of the PMS business: 2 months from approval, or 45 working days inside a group", () => {
  assert.equal(after("transfer-other-group", "2026-12-31"), "2027-02-28");
  assert.equal(after("transfer-same-group", "2027-01-04"), "2027-03-08"); // nine full weeks
  assert.match(item("transfer-approval").duty, /before/i);
  /* SEBI's later answer: no consent, but every client is told and may leave */
  assert.match(item("transfer-approval").duty, /Tell every client/);
  assert.match(item("transfer-approval").duty, /exit without an exit load/);
});

test("fit and proper: tell SEBI in 15 working days, replace the person in 30, an owner has 6 months", () => {
  assert.equal(after("fit-proper-event", "2027-01-04"), "2027-01-25");
  assert.equal(after("fit-proper-replace", "2027-01-04"), "2027-02-15");
  assert.equal(after("fit-proper-owner", "2027-01-04"), "2027-07-04");
  assert.equal(deadlineAfter(item("fit-proper-event"), "2026-04-15", null).kind, "not-in-force");
  assert.equal(deadlineAfter(item("fit-proper-event"), "2026-04-16", null).kind, "date");
});

test("someone advertises for the firm without consent: 7 days, only from 8 April 2027", () => {
  assert.equal(deadlineAfter(item("advert-without-consent"), "2027-04-07", null).kind, "not-in-force");
  assert.equal(after("advert-without-consent", "2027-04-08"), "2027-04-15");
});

test("a SEBI show-cause notice: 21 days at most", () => {
  assert.equal(after("sebi-notice-reply", "2027-01-04"), "2027-01-25");
  assert.match(item("sebi-notice-reply").duty, /at most|or less|sooner/i);
});

test("rules already in force stay on the page: social media names and accreditation", () => {
  assert.equal(item("social-media-names").startsOn, "2026-05-01");
  assert.equal(item("accreditation").startsOn, "2026-11-05");
  for (const today of [TODAY, "2028-04-01"]) {
    const shown = JSON.stringify(buildView(ALL_ITEMS, {}, today, null).bigChanges.filter((c) => c.date <= today));
    for (const id of ["social-media-names", "fit-proper-event"]) assert.ok(shown.includes(`"${id}"`), `${id} on ${today}`);
  }
});

test("general duties that SEBI may not have started for PMS firms are an officer question, not a deadline", () => {
  const i = item("intermediaries-general");
  assert.equal(i.status, "Needs officer decision");
  assert.equal(i.period.kind, "not-known");
  const q = OPEN_QUESTIONS.find((x) => i.openQuestions!.includes(x.number))!;
  assert.match(q.question, /Gazette/);
  assert.equal(marks("INTERMEDIARIES-REGS", "12(1)").mark, "Needs officer decision");
});

test("the advertisement code cites both the circular and the regulation behind it", () => {
  for (const doc of ["AD-2026", "INTERMEDIARIES-REGS", "REG-2026"] as const) assert.ok(cites("advertisement-code").includes(doc), doc);
});

test("no two duties start from the same event", () => {
  const events = ALL_ITEMS.flatMap((i) => (i.period.kind === "after-event" && !i.replacedBy ? [i.period.event] : []));
  assert.deepEqual(events.filter((e, n) => events.indexOf(e) !== n), []);
});

test("these documents are read in full, and the topic is on the page", () => {
  for (const id of ["sebi-77159", "sebi-79499", "sebi-43783", "sebi-77534", "sebi-97443", "sebi-100005", "sebi-105373", "sebi-105618", "sebi-100963", "sebi-105152", "apmi-126", "apmi-128"]) {
    const d = DOCUMENTS.find((x) => x.id === id)!;
    assert.equal(d.read, "In full", id);
    assert.ok(d.verdict, id);
    assert.equal(d.pending, undefined, id);
  }
  assert.ok(TOPICS.some((t) => t.title === "Complaints, clients and changes at the firm"));
});

/* ── SEBI's PARAS portal ── */

test("an alert SEBI puts on the PARAS portal is answered by the 21st day", () => {
  assert.equal(after("paras-alert", "2027-01-04"), "2027-01-25");
  assert.deepEqual(cites("paras-alert"), ["PARAS-MANUAL", "APMI-CMM"]);
  assert.equal(marks("PARAS-MANUAL", "5.3").mark, "Event-based duty");
});

test("the monitoring module names the portal address and every document it comes from", () => {
  const i = item("compliance-monitoring-module");
  for (const doc of ["CMM-2025", "MC-2025", "APMI-CMM", "PARAS-MANUAL"] as const) assert.ok(cites(i.id).includes(doc), doc);
  assert.match(JSON.stringify(i.filing), /pms\.apmiindia\.org/);
  assert.match(JSON.stringify(i.steps), /Board or partners/);
  for (const [doc, para] of [["CMM-2025", "2.2"], ["CMM-2025", "Annexure B 37"], ["PARAS-MANUAL", "7.1"]] as const) {
    assert.equal(marks(doc, para).mark, "Duty with deadline", `${doc} ${para}`);
  }
  assert.ok(REGISTER.some((r) => r.doc === "APMI-CMM"));
  for (const id of ["apmi-130", "apmi-132"]) assert.equal(DOCUMENTS.find((d) => d.id === id)!.read, "In full", id);
});
