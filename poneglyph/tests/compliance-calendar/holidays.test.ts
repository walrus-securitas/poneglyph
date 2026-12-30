/* One official holiday list for every tool. The lists were read in the exchanges'
   own notices on 24 December 2026. Dates below were counted by hand on them. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Brief } from "@/app/compliance-brief/Brief";
import { Calendar } from "@/app/compliance-calendar/Calendar";
import { RuleLab } from "@/app/rule-lab/RuleLab";
import { addCalendarDays, isWorkingDay } from "@/lib/compliance-calendar/dates";
import { DOCUMENTS } from "@/lib/compliance-calendar/documents";
import { datedEntries, datesFor, deadlineAfter, placeOf } from "@/lib/compliance-calendar/engine";
import { EXCHANGE_DAYS, HOLIDAY_LISTS, HOLIDAY_QUESTION } from "@/lib/compliance-calendar/holidays";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { OPEN_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import { planSteps } from "@/lib/compliance-calendar/plan";
import { SAFER_LABEL } from "@/lib/compliance-calendar/types";
import { aimFor, buildView } from "@/lib/compliance-calendar/view";
import { forPage } from "@/lib/rule-lab/finder";
import { replay } from "@/lib/rule-lab/replay";
import { SAMPLE_CASES } from "@/lib/rule-lab/sample-cases";

const ROOT = process.env.CALENDAR_ROOT ?? process.cwd();
const item = (id: string) => ALL_ITEMS.find((i) => i.id === id)!;
const after = (id: string, date: string) => {
  const r = deadlineAfter(item(id), date, EXCHANGE_DAYS);
  return r.kind === "date" ? r : assert.fail(r.kind);
};
const monthly = (covers: string) => datesFor(item("monthly-report"), "2026-01-01", "2027-12-31", EXCHANGE_DAYS).find((e) => e.covers === covers)!;
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

test("three official lists: weekdays only, in order, from an exchange's own site", () => {
  assert.deepEqual(HOLIDAY_LISTS.map((l) => [l.year, l.days.length]), [[2025, 14], [2026, 16], [2027, 10]]);
  const all = HOLIDAY_LISTS.flatMap((l) => l.days.map((d) => d.date));
  assert.deepEqual(all, [...new Set(all)].sort());
  for (const l of HOLIDAY_LISTS) {
    for (const d of l.days) {
      assert.equal(Number(d.date.slice(0, 4)), l.year);
      assert.ok(![0, 6].includes(new Date(`${d.date}T00:00:00Z`).getUTCDay()), d.date);
    }
    for (const id of l.docs) {
      const doc = DOCUMENTS.find((x) => x.id === id)!;
      assert.match(doc.link, /^https:\/\/(nsearchives\.nseindia|www\.bseindia)\.com\//, id);
      assert.equal(doc.read, "In full");
    }
  }
  /* added later, for the elections in Maharashtra */
  assert.ok(all.includes("2026-01-15"));
  assert.deepEqual([EXCHANGE_DAYS.from, EXCHANGE_DAYS.to], ["2025-01-01", "2027-12-31"]);
});

test("no other file holds a holiday list, and no tool runs without this one", () => {
  const files = (dir: string): string[] => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${dir}/${f.name}`) : [`${dir}/${f.name}`]));
  const code = ["lib/compliance-calendar", "lib/rule-lab", "app/compliance-calendar", "app/compliance-brief", "app/rule-lab"].flatMap(files).filter((f) => /\.tsx?$/.test(f) && !f.endsWith("/holidays.ts"));
  for (const f of code) {
    const s = readFileSync(join(ROOT, f), "utf8");
    assert.doesNotMatch(s, /holidays:\s*\[\s*[^\]\s]/, f);
    for (const call of s.match(/\b(buildView|buildBrief|planSteps|datesFor|datedEntries|deadlineAfter|laterDeadlines|nextEntry|lastTimeText|check|tryAction)\([^;\n]*/g) ?? []) assert.doesNotMatch(call, /, null\)/, `${f}: ${call}`);
  }
});

test("a holiday in between: the earlier date is shown, and the later one beside it", () => {
  /* 7 working days after 31 March 2026: 1, 2, 3, 6, 7, 8, 9 April. Without Good Friday, 3 April: 10 April */
  const e = monthly("March 2026");
  assert.deepEqual([e.due, e.holidays, e.certainty], ["2026-04-09", { due: "2026-04-10", names: ["Good Friday"] }, SAFER_LABEL]);
  /* no holiday from 1 to 11 January 2027 */
  const f = monthly("December 2026");
  assert.deepEqual([f.due, f.holidays, f.certainty, f.holidaysChecked], ["2027-01-11", null, null, true]);
});

test("rules that name the stock exchanges' working days use the list, with one date only", () => {
  /* closed on 10, 22 and 26 March 2027 */
  const f = after("fit-proper-event", "2027-03-08");
  assert.deepEqual([f.due, f.holidays, f.certainty], ["2027-04-01", null, null]);
  /* closed on 14, 15 and 19 April 2027: 16, 20, 21 April */
  assert.equal(after("advertisement-code", "2027-04-13").due, "2027-04-21");
  const named = ALL_ITEMS.filter((i) => i.period.kind === "after-event" && i.period.exchangeDays);
  assert.deepEqual(named.map((i) => i.id).sort(), ["advertisement-code", "aif-sme-trades", "aif-swaps-cover-breach", "fit-proper-event", "fit-proper-replace"]);
  /* a trading day is a day on which the exchange is open */
  for (const i of named) assert.ok(i.sources.some((s) => /working days? of the (recognised|nation-wide) stock exchanges|trading days?/.test(s.quote ?? "")), i.id);
});

test("a waiting time ends on the later day, and the deadline after it is the earlier one", () => {
  /* 21 working days after Monday 4 January 2027: 2 February, or 3 February without 26 January. Then 5 more */
  const r = after("kyc-not-opened", "2027-01-04");
  assert.deepEqual([r.waitEnds, r.due, r.holidays?.due], ["2027-02-03", "2027-02-09", "2027-02-10"]);
  /* 22 and 26 March, 14, 15 and 19 April would push the end of the wait to 20 April, the deadline itself.
     So both are counted Monday to Friday: 13 and 20 April. Without the holidays: 27 April */
  const many = after("kyc-not-opened", "2027-03-15");
  assert.deepEqual([many.waitEnds, many.due, many.holidays?.due, many.holidays?.names.length], ["2027-04-13", "2027-04-20", "2027-04-27", 5]);
  for (let d = "2026-12-24"; d <= "2027-10-31"; d = addCalendarDays(d, 1)) {
    const x = after("kyc-not-opened", d);
    assert.ok(x.waitEnds! < x.due, d);
  }
});

test("two readings and a holiday: each later date is shown once", () => {
  const near = after("disclosure-document-change", "2027-04-01");
  /* 2, 5, 6, 7, 8, 9, 12 April. No holiday before 14 April */
  assert.deepEqual([near.due, near.holidays], ["2027-04-12", null]);
  /* from 9 April: 12 to 16, 19, 20 April. Without 14, 15 and 19 April it is 23 April, but 15 calendar days end on 24 April */
  const far = after("disclosure-document-change", "2027-04-09");
  assert.deepEqual([far.due, far.holidays?.due, far.other?.due], ["2027-04-20", "2027-04-23", "2027-04-24"]);
  /* one more closed day would pass the 15 calendar days, which then come first */
  const more = { ...EXCHANGE_DAYS, holidays: [...EXCHANGE_DAYS.holidays, { date: "2027-04-21", name: "test" }] };
  const r = deadlineAfter(item("disclosure-document-change"), "2027-04-09", more);
  assert.ok(r.kind === "date" && r.due === "2027-04-20" && r.holidays === null && r.other?.due === "2027-04-24");
});

test("a due date on a holiday names the working day before it", () => {
  /* 14 and 15 April 2027 are both holidays */
  const e = datesFor(item("offsite-inspection-data"), "2027-04-01", "2027-04-30", EXCHANGE_DAYS)[0];
  assert.deepEqual([e.due, e.suggested], ["2027-04-15", "2027-04-13"]);
});

test("no suggested step falls on a weekend or a listed holiday", () => {
  const dated = ALL_ITEMS.filter((i) => placeOf(i) === "dated");
  let n = 0;
  for (const e of datedEntries(dated, "2026-12-24", "2027-12-31", EXCHANGE_DAYS)) {
    const plan = planSteps(e.item, { deadline: aimFor(e) }, "2026-12-24", EXCHANGE_DAYS);
    for (const s of plan.values()) {
      n++;
      assert.ok(isWorkingDay(s.date, EXCHANGE_DAYS), `${e.item.id} ${s.step.id} ${s.date}`);
      for (const id of s.step.dependsOn) assert.ok(plan.get(id)!.date <= s.date, `${e.item.id}: ${id} comes after ${s.step.id}, ${s.date}`);
    }
  }
  assert.ok(n > 150);
  /* closed on 14, 15 and 19 April 2027. Due 21 April: submit by 16 April, sign by 12 April,
     so the papers for the signature cannot wait until 13 April, one week before */
  const cmm = item("compliance-monitoring-module");
  assert.deepEqual([...planSteps(cmm, { deadline: "2027-04-21" }, "2027-02-15", EXCHANGE_DAYS).values()].slice(1).map((s) => s.date), ["2027-04-12", "2027-04-12", "2027-04-16"]);
  /* 3 working days before Friday 29 January 2027: 28, 27, 25. 26 January is Republic Day */
  const a = item("accessibility-audit");
  assert.equal([...planSteps(a, { deadline: "2027-01-29" }, "2026-12-24", EXCHANGE_DAYS).values()].at(-1)!.date, "2027-01-25");
});

test("after the last list ends, the page says that holidays were not checked", () => {
  assert.equal(after("kyc-upload-kra", "2027-12-28").holidaysChecked, true);
  assert.equal(after("kyc-upload-kra", "2027-12-29").holidaysChecked, false);
});

test("the list never makes a deadline later than Monday to Friday, except where the rule says so", () => {
  const bare = buildView(ALL_ITEMS, {}, "2026-12-24", { ...EXCHANGE_DAYS, holidays: [] });
  const real = buildView(ALL_ITEMS, {}, "2026-12-24", EXCHANGE_DAYS);
  assert.deepEqual(real.windowRows.filter((r) => r.kind === "Deadline").map((r) => r.date), bare.windowRows.filter((r) => r.kind === "Deadline").map((r) => r.date));
  assert.deepEqual(real.overdue.map((e) => e.due), bare.overdue.map((e) => e.due));
});

test("Rule Replay: a filing between the two counts goes to the officer, with question 1", () => {
  const r = replay(SAMPLE_CASES.find((c) => c.id === "change-4")!);
  assert.equal(r.old.verdict, "Needs officer decision");
  assert.equal(r.old.results.find((x) => x.verdict === "Needs officer decision")!.question, HOLIDAY_QUESTION);
  assert.equal(HOLIDAY_QUESTION, 1);
  assert.match(OPEN_QUESTIONS.find((q) => q.number === HOLIDAY_QUESTION)!.question, /Whose holidays count/);
});

test("the pages name the list, its years and its sources, and no longer say that holidays are not checked", () => {
  const calendar = text(renderToStaticMarkup(createElement(Calendar, { date: "2026-12-24" })));
  const brief = text(renderToStaticMarkup(createElement(Brief, { date: "2026-12-24" })));
  const lab = text(renderToStaticMarkup(createElement(RuleLab, { found: forPage() })));
  assert.match(lab, /holiday list and sources are the same as in the Compliance Calendar/);
  assert.doesNotMatch(lab, /Sample holiday list/);
  for (const [name, page] of [["calendar", calendar], ["brief", brief]]) {
    assert.match(page, /stock exchange holidays/i, name);
    assert.match(page, /2025 to 2027/, name);
    assert.doesNotMatch(page, /Holidays are not checked|Sample holiday list/, name);
  }
  assert.ok(calendar.includes("Finish by 25 January 2027") && !calendar.includes("Finish by 26 January 2027"));
  assert.ok(calendar.includes("26 January 2027: Republic Day"));
  /* 14 and 15 April 2027 are holidays, so filings due on the 15th must go out by the 13th */
  assert.ok(text(renderToStaticMarkup(createElement(Calendar, { date: "2027-04-01" }))).includes("Aim for 13 April 2027"));
  assert.ok(calendar.includes("15 January 2026: Municipal Corporation Election in Maharashtra"));
});
