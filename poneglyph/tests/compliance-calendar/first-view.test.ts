/* The page as a busy compliance officer sees it: overdue, the next 2 months and
   decisions first; event duties under "If this happens"; the rest under "All
   duties". Nothing is left out without a count. Expected dates are worked out
   by hand from the rules in the sources, on weekdays only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Calendar } from "@/app/compliance-calendar/Calendar";
import { inUse, placeOf, type FirmAnswers } from "@/lib/compliance-calendar/engine";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { OPEN_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import { buildView, sourceStart } from "@/lib/compliance-calendar/view";

const TODAY = "2026-12-24";
const view = (today = TODAY, answers: FirmAnswers = {}) => buildView(ALL_ITEMS, answers, today, null);
const DAYS = ["2026-01-01", TODAY, "2027-01-31", "2027-04-01", "2028-02-29", "2030-04-02", "2035-12-31"];
const ANSWERS: FirmAnswers[] = [{}, { "aum-band": "small-size", "old-investments": "no", advertises: "no", "eligible-fund-manager": "no" }];

/* ── overdue ── */

test("overdue shows the last date that has gone by, newest first", () => {
  const v = view();
  const got = v.overdue.map((e) => [e.due, e.item.id]);
  /* November's reports: 7 working days after 30 November is Wednesday 9 December */
  /* CAMS KRA asked firms to finish moving to the new registry by 20 December */
  assert.deepEqual(got.slice(0, 5), [
    ["2026-12-20", "kyc-new-registry"],
    ["2026-12-15", "aml-monthly-reports"],
    ["2026-12-15", "aml-other-reports"],
    ["2026-12-09", "monthly-report"],
    ["2026-12-07", "complaints-on-website"],
  ]);
  assert.ok(got.every(([d]) => d >= v.lookBack && d < TODAY));
  assert.equal(v.lookBack, "2026-10-24");
});

test("a date that is older than 2 months is still there, in a list of its own", () => {
  const v = view();
  const older = Object.fromEntries(v.overdueOlder.map((e) => [e.item.id, e.due]));
  /* 15 days after 30 September; 6 months after 31 March; 60 days after 31 March */
  assert.equal(older["cyber-quarterly-report"], "2026-10-15");
  assert.equal(older["net-worth-certificate"], "2026-09-30");
  assert.equal(older["performance-audit-report"], "2026-05-30");
  assert.ok(v.overdueOlder.every((e) => e.due < v.lookBack));
});

test("a duty is in the overdue lists at most once, and only while its rule applied", () => {
  for (const today of DAYS) {
    const v = view(today);
    const ids = [...v.overdue, ...v.overdueOlder].map((e) => e.item.id);
    assert.equal(new Set(ids).size, ids.length, today);
    for (const e of [...v.overdue, ...v.overdueOlder]) {
      assert.ok(e.due < today, `${today} ${e.item.id}`);
      if (e.item.startsOn) assert.ok(e.due >= e.item.startsOn, `${today} ${e.item.id}`);
      /* nothing can be overdue before the oldest rule we found for it */
      assert.ok(e.due >= sourceStart(e.item)!, `${today} ${e.item.id}`);
    }
  }
});

test("a deadline is due today, and overdue only tomorrow", () => {
  const ids = (today: string) => view(today).overdue.map((e) => e.item.id);
  assert.ok(!ids("2027-01-31").includes("accessibility-audit"));
  assert.ok(ids("2027-02-01").includes("accessibility-audit"));
});

/* ── decisions ── */

test("every open question of a shown duty is under Decisions needed, once, with the urgent ones first", () => {
  const v = view(TODAY, { "runs-aif": "not-sure" });
  const all = [...v.decisions, ...v.decisionsLater].map((d) => d.question.number);
  assert.deepEqual([...all].sort((a, b) => a - b), OPEN_QUESTIONS.map((q) => q.number));
  const soon = new Set([...v.overdue.map((e) => e.item), ...v.windowRows.flatMap((r) => (r.kind === "Deadline" ? [r.entry.item] : r.kind === "Prepare" ? [r.item] : r.change.items))]);
  for (const d of v.decisions) assert.ok(d.items.some((i) => soon.has(i)), `question ${d.question.number}`);
  for (const d of v.decisionsLater) assert.ok(!d.items.some((i) => soon.has(i)), `question ${d.question.number}`);
  /* the KYC clean-up ends in February, so question 5 is urgent; 24 needs an arbitration first */
  assert.ok(v.decisions.some((d) => d.question.number === 5));
  assert.ok(v.decisionsLater.some((d) => d.question.number === 24));
});

test("decisions are ranked by the next date they affect", () => {
  for (const today of DAYS) {
    const v = view(today);
    const dates = v.decisions.map((d) => d.date);
    assert.ok(dates.every((d) => d !== null && d <= v.windowEnd), today);
    assert.deepEqual(dates, [...dates].sort(), today);
    const later = v.decisionsLater.map((d) => d.date);
    const known = later.filter((d) => d !== null);
    assert.deepEqual(later, [...known.sort(), ...later.filter((d) => d === null)], `${today}: no date comes last`);
    assert.ok(known.every((d) => d > v.windowEnd), today);
  }
  const v = view();
  const date = (n: number) => [...v.decisions, ...v.decisionsLater].find((d) => d.question.number === n)!.date;
  /* the registry date has gone by and does not come back, so it is first */
  assert.equal(v.decisions[0].question.number, 46);
  assert.equal(date(46), "2026-12-20");
  /* the KYC circular starts today and counts in working days */
  assert.equal(date(1), "2026-12-24");
  /* the KYC clean-up: 3 months from 25 November, that day counted */
  assert.equal(date(5), "2027-02-24");
  assert.equal(date(21), "2027-01-15");
  assert.equal(date(24), null, "an arbitration has no date");
});

test("a question about hidden duties only is hidden with them", () => {
  const v = view(TODAY, { "aum-band": "small-size" });
  const all = [...v.decisions, ...v.decisionsLater].map((d) => d.question.number);
  assert.ok(!all.includes(16));
  assert.ok(all.includes(15));
});

/* ── event duties without a number of days ── */

test("a duty that starts with an event is under If this happens, also when SEBI gives no days", () => {
  const undated = ALL_ITEMS.filter((i) => i.happens).map((i) => i.id).sort();
  assert.deepEqual(undated, [
    "aif-angel-follow-on", "aif-associate-deals", "aif-borrowing-shortfall", "aif-category-change", "aif-co-investment", "aif-control-approval",
    "aif-excuse-investor", "aif-extend-tenure", "aif-inoperative", "aif-launch", "aif-launch-direct", "aif-material-change", "aif-overseas-limit",
    "aif-pledge", "aif-retained-money", "aif-sebi-requests", "aif-strategy-change", "aif-tell-changes", "aif-test-report-breach",
    "aif-unsold-investments", "aif-value-move",
    "aml-authority-orders", "before-client-signs", "client-access", "client-leaves", "control-approval", "cyber-auditor",
    "cyber-software-parts", "cyber-testing", "death-on-hold", "firm-details-changed", "insider-breach", "report-non-compliance",
    "scores-review", "sebi-information", "sebi-written-answers", "surrender-registration", "transfer-approval",
  ]);
  for (const id of undated) {
    const i = ALL_ITEMS.find((x) => x.id === id)!;
    assert.equal(placeOf(i), "event", id);
    assert.notEqual(i.period.kind, "after-event", id);
  }
  for (const i of ALL_ITEMS) if (i.period.kind === "after-event") assert.equal(placeOf(i), i.status === "Waiting for SEBI details" ? "waiting-for-sebi" : "event", i.id);
});

/* ── counts ── */

test("the counts add up to every duty, on any day and for any answers", () => {
  for (const today of DAYS) {
    for (const answers of ANSWERS) {
      const { counts: c, ...v } = view(today, answers);
      assert.equal(c.total, inUse(ALL_ITEMS, answers).length);
      assert.equal(c.dated + c.events + c.noExactDate + c.waiting + c.replaced + c.hidden, c.total, today);
      assert.deepEqual([c.events, c.noExactDate, c.waiting, c.replaced, c.hidden], [v.events.length, v.noExactDate.length, v.waiting.length, v.replaced.length, v.hidden.length]);
    }
  }
});

test("a replaced duty with a date is counted as replaced only", () => {
  const old = { ...ALL_ITEMS.find((i) => i.id === "monthly-report")!, endsOn: "2026-06-30" };
  const { counts } = buildView([old], {}, TODAY, null);
  assert.deepEqual([counts.total, counts.dated, counts.replaced], [1, 0, 1]);
});

const page = (date: string) =>
  renderToStaticMarkup(createElement(Calendar, { date })).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

test("the page starts with overdue, the next 2 months and decisions, each with its count", () => {
  const v = view();
  const text = page(TODAY);
  const order = [
    `Overdue unless done (${v.overdue.length + v.overdueOlder.length})`,
    `Next 2 months (${v.windowRows.length})`,
    `Decisions needed (${v.decisions.length + v.decisionsLater.length})`,
    `If this happens (${v.counts.events})`,
    `All duties (${v.counts.dated + v.counts.noExactDate + v.counts.waiting + v.counts.replaced})`,
  ].map((t) => text.lastIndexOf(t));
  assert.ok(order.every((at, n) => at > 0 && (n === 0 || at > order[n - 1])), order.join(", "));
  assert.match(text, new RegExp(`${v.counts.total} duties in all`));
  assert.match(text, /Draft\. Not legal advice\. Needs compliance officer review before use\./);
  assert.doesNotMatch(text, /\b(you are|fully|is) compliant\b/i);
});

test("a list that is closed says how many it holds", () => {
  const v = view();
  const text = page(TODAY);
  assert.ok(text.includes(`Due longer ago (${v.overdueOlder.length})`));
  assert.ok(text.includes(`Other decisions (${v.decisionsLater.length})`));
  assert.ok(text.includes(`Waiting for SEBI (${v.waiting.length})`));
});

test("steps of the next 2 months are on the row, with a date and a person, before it is opened", () => {
  const text = page(TODAY);
  /* due 11 January 2027. One working day before is Friday 8 January */
  assert.match(text, /File with SEBI: fill in the Annexure 5A format on the portal and submit\. Finish by 8 January 2027\. Compliance officer/);
});
