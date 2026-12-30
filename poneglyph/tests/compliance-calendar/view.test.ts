import { test } from "node:test";
import assert from "node:assert/strict";
import { inUse, noDateText, type FirmAnswers } from "@/lib/compliance-calendar/engine";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { buildView, coversText, forceText, inForceText, nextEntry, sourceStart, rowLabel, whenText, withinText, type Row } from "@/lib/compliance-calendar/view";

const TODAY = "2026-12-23";
const view = (today = TODAY, answers: FirmAnswers = {}) => buildView(ALL_ITEMS, answers, today, null);
const item = (id: string) => ALL_ITEMS.find((i) => i.id === id)!;
const idOf = (r: Row) => (r.kind === "Rule starts" ? "rule-start" : r.kind === "Deadline" ? r.entry.item.id : r.item.id);
const list = (rows: Row[]) => rows.map((r) => [r.kind, r.date, idOf(r)]);

/* ── next 2 months ── */

test("from 1 February 2027 the window includes its last day, 1 April 2027", () => {
  const v = view("2027-02-01");
  assert.equal(v.windowEnd, "2027-04-01");
  assert.ok(list(v.windowRows).some(([k, d]) => k === "Rule starts" && d === "2027-04-01"));
  const before = view("2027-01-31");
  assert.equal(before.windowEnd, "2027-03-31");
  assert.ok(!before.windowRows.some((r) => r.kind === "Rule starts"));
});

test("from 23 December 2026 it shows the 7, 11, 15 and 31 January deadlines", () => {
  const january = list(view().windowRows).filter(([k, d]) => k === "Deadline" && d < "2027-02-01");
  assert.deepEqual(january, [
    ["Deadline", "2027-01-07", "complaints-on-website"],
    ["Deadline", "2027-01-11", "monthly-report"],
    ["Deadline", "2027-01-15", "offsite-inspection-data"],
    ["Deadline", "2027-01-15", "aml-monthly-reports"],
    ["Deadline", "2027-01-15", "aml-other-reports"],
    ["Deadline", "2027-01-15", "cyber-quarterly-report"],
    ["Deadline", "2027-01-31", "accessibility-audit"],
  ]);
});

test("a filing due on the last day of the window is included", () => {
  assert.ok(view("2026-11-11").windowRows.some((r) => r.kind === "Deadline" && r.date === "2027-01-11"));
});

test("preparation for 1 April and 8 April is in the window from 23 December", () => {
  const prep = view().windowRows.filter((r) => r.kind === "Prepare").map(idOf);
  for (const id of ["net-worth-definition", "key-people", "client-agreement", "regulations-replaced", "advertisement-code"]) {
    assert.ok(prep.includes(id), id);
  }
});

test("a Prepare row is always for something later than the window, or for a rule start", () => {
  for (const today of [TODAY, "2027-02-01", "2027-06-15", "2028-01-10"]) {
    const v = view(today);
    for (const r of v.windowRows) {
      if (r.kind !== "Prepare") continue;
      assert.ok(r.entry ? r.entry.due > v.windowEnd : r.item.startsOn! > today, `${today} ${idOf(r)}`);
      assert.ok(r.steps.every((s) => s.date <= v.windowEnd));
    }
  }
});

test("the count at the top matches the deadlines in the window", () => {
  const v = view();
  assert.equal(v.deadlineCount, 11);
  assert.deepEqual([v.nextDeadline?.item.id, v.nextDeadline?.due], ["complaints-on-website", "2027-01-07"]);
});

test("rule starts are also in the month list", () => {
  const april = view().months.find((m) => m.label === "April 2027")!.rows;
  assert.deepEqual(april.filter((r) => r.kind === "Rule starts").map((r) => r.date), ["2027-04-01", "2027-04-08"]);
});

/* ── combined monthly report ── */

test("one monthly row, with both filings and both sources inside", () => {
  const i = item("monthly-report");
  assert.equal(i.title, "Monthly report to SEBI and APMI");
  assert.ok(i.steps.some((s) => s.action.startsWith("File with SEBI")));
  assert.ok(i.steps.some((s) => s.action.startsWith("File with APMI")));
  assert.deepEqual(i.sources.map((s) => s.paragraph.split(":")[0]), ["SEBI filing", "APMI filing"]);
  assert.equal(coversText(view().windowRows.flatMap((r) => (r.kind === "Deadline" && idOf(r) === "monthly-report" ? [r.entry] : []))[0]), "December 2026 report");
});

/* ── labels ── */

test("a row has a label only when something is uncertain", () => {
  const label = (id: string) => rowLabel(item(id), nextEntry(item(id), TODAY, null));
  assert.equal(label("monthly-report"), null);
  assert.equal(label("accessibility-audit"), null);
  assert.equal(label("client-agreement"), "Needs officer decision");
  /* SEBI's letter of 28 July 2025 and APMI's portal manual give different days */
  assert.equal(label("compliance-monitoring-module"), "Safer date, needs officer decision");
  assert.equal(label("liquid-assets"), "Safer date, needs officer decision");
  for (const i of ALL_ITEMS) assert.doesNotMatch(rowLabel(i, nextEntry(i, TODAY, null)) ?? "", /^Checked/);
});

test("every dated item can show its date in any list", () => {
  assert.equal(nextEntry(item("liquid-assets"), TODAY, null)?.due, "2028-03-31");
  assert.equal(nextEntry(item("accessibility-audit"), "2027-03-01", null)?.due, "2027-01-31");
  assert.equal(nextEntry(item("client-agreement"), TODAY, null), null);
});

/* ── nothing disappears ── */

const change = (date: string, today = TODAY) => view(today).bigChanges.find((c) => c.date === date)!;

test("big changes: 99 and 106 days left, each with its rules", () => {
  const [regs, ads] = [change("2027-04-01"), change("2027-04-08")];
  assert.deepEqual([regs.daysLeft, ads.daysLeft], [99, 106]);
  assert.ok(regs.items.some((i) => i.id === "client-agreement"));
  assert.deepEqual(ads.items.map((i) => i.id).sort(), ["advert-without-consent", "advertisement-code"]);
});

test("the KYC changes: one started on 3 December, one starts tomorrow", () => {
  assert.equal(change("2026-12-03").daysLeft, -20);
  assert.deepEqual(change("2026-12-03").items.map((i) => i.id), ["kyc-outside-india"]);
  assert.equal(change("2026-12-24").daysLeft, 1);
  assert.deepEqual(change("2026-12-24").items.map((i) => i.id).sort(), ["kyc-account-closed", "kyc-not-opened", "kyc-process-changes"]);
});

test("a rule that has started stays on the page as Now in force", () => {
  const started = ALL_ITEMS.filter((i) => i.startsOn && i.type !== "Regular filing" && i.status !== "Waiting for SEBI details");
  assert.ok(started.length > 5);
  for (const i of started) {
    /* its start date has a card, and the card never goes away */
    for (const today of [i.startsOn!, "2028-06-15", "2035-12-31"]) {
      assert.ok(change(i.startsOn!, today)?.items.includes(i), `${i.id} on ${today}`);
      assert.match(forceText(i, today) ?? "", /^Now in force since /, i.id);
    }
  }
  assert.equal(forceText(item("kyc-outside-india"), "2026-12-02"), "Starts 3 December 2026");
  assert.equal(forceText(item("kyc-outside-india"), TODAY), "Now in force since 3 December 2026");
  assert.equal(forceText(item("monthly-report"), TODAY), null);
});

test("on any day, every item is shown somewhere or listed as hidden", () => {
  const answerSets: FirmAnswers[] = [{}, { "aum-band": "small-size", "old-investments": "no", advertises: "no" }, { "runs-aif": "not-sure" }, { "runs-aif": "aif-3" }];
  for (const today of ["2026-01-01", TODAY, "2027-01-31", "2027-02-01", "2027-04-01", "2028-02-29", "2028-04-02", "2030-04-02"]) {
    for (const answers of answerSets) {
      const v = view(today, answers);
      const seen = new Set([
        ...v.months.flatMap((m) => m.rows.map(idOf)),
        ...[...v.later, ...v.overdue, ...v.overdueOlder].map((e) => e.item.id),
        ...[...v.events, ...v.noExactDate, ...v.replaced, ...v.hidden].map((i) => i.id),
        ...v.waiting.map((w) => w.item.id),
      ]);
      for (const i of inUse(ALL_ITEMS, answers)) assert.ok(seen.has(i.id), `${today}: ${i.id}`);
    }
  }
});

test("row keys are unique in every list", () => {
  for (const today of [TODAY, "2027-02-01", "2027-04-01"]) {
    const keys = view(today).windowRows.map((r) => r.key);
    assert.equal(new Set(keys).size, keys.length);
  }
});

test("answers hide items, and hidden items are listed", () => {
  const v = view("2027-02-15", { advertises: "no" });
  assert.deepEqual(v.hidden.map((i) => i.id), ["advertisement-code"]);
  /* someone else can still misuse the firm's name, so that rule stays */
  const row = v.windowRows.find((r) => r.kind === "Rule starts" && r.date === "2027-04-08")!;
  assert.deepEqual(row.kind === "Rule starts" && row.change.items.map((i) => i.id), ["advert-without-consent"]);
});

/* ── wording ── */

test("rules that simply apply show a start date, not a missing date", () => {
  assert.equal(noDateText(item("client-agreement"), TODAY), "Applies from 1 April 2027");
  assert.equal(noDateText(item("client-agreement"), "2027-04-01"), "Now in force");
  assert.equal(noDateText(item("compliance-officer-separate"), TODAY), "Applies now");
});

test("event rows never show only the later of two readings", () => {
  assert.equal(withinText(item("disclosure-document-change")), "Within 7 working days or 15 calendar days, whichever is earlier");
  assert.equal(withinText(item("related-party-disclosure-update")), "Within 7 calendar days");
  assert.equal(withinText(item("cyber-vapt-report")), "Within 1 month");
});

test("plain words for how far away a date is", () => {
  assert.deepEqual(
    ["2026-12-23", "2026-12-24", "2027-01-07", "2026-12-22", "2026-12-20"].map((d) => whenText(TODAY, d)),
    ["today", "tomorrow", "in 15 days", "yesterday", "3 days ago"]
  );
});

test("something SEBI has not issued yet is never called 'already in force'", () => {
  assert.equal(inForceText(item("intermediaries-general")), "Not certain. We found no Gazette notice that starts these duties.");
  for (const i of ALL_ITEMS) {
    if (i.status === "Waiting for SEBI details") assert.ok(i.startsOn ?? i.forceNote, i.id);
    const says = inForceText(i).startsWith("Already in force");
    if (says) assert.ok(sourceStart(i)! <= "2026-12-24", `${i.id} says it is in force, but its oldest source starts on ${sourceStart(i)}`);
  }
  assert.match(inForceText(item("monthly-report")), /^Already in force\. Our oldest source/);
});
