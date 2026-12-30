/* The AIF part of the calendar. Every date below was worked out by hand from the
   Regulations and the Master Circular, before the code was run. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Calendar } from "@/app/compliance-calendar/Calendar";
import { buildBrief } from "@/lib/compliance-calendar/brief";
import { DOCUMENTS, dutiesOf } from "@/lib/compliance-calendar/documents";
import { alsoFor, answerTo, applies, datesFor, deadlineAfter, inUse, laterDeadlines, type FirmAnswers } from "@/lib/compliance-calendar/engine";
import { FIRM_QUESTIONS } from "@/lib/compliance-calendar/firm-questions";
import { SHARED_IDS } from "@/lib/compliance-calendar/aif-shared";
import { ALL_ITEMS, TOPICS } from "@/lib/compliance-calendar/items";
import { SOURCES } from "@/lib/compliance-calendar/sources";
import { buildView } from "@/lib/compliance-calendar/view";

const TODAY = "2026-12-25";
const KINDS = ["aif-1", "aif-2", "aif-3", "aif-angel"] as const;
const item = (id: string) => {
  const found = ALL_ITEMS.find((i) => i.id === id);
  assert.ok(found, id);
  return found;
};
const aif = ALL_ITEMS.filter((i) => i.appliesTo.decidedBy?.question === "runs-aif");
const pms = ALL_ITEMS.filter((i) => !aif.includes(i));
const dues = (id: string, from: string, to: string) => datesFor(item(id), from, to, null).map((e) => e.due);

/* ── off by default ── */

test("without an answer, or with No, the page is the PMS page: no AIF duty, no AIF words, nothing counted", () => {
  assert.equal(answerTo("runs-aif", {}), "no");
  for (const answers of [{}, { "runs-aif": "no" }] as FirmAnswers[]) {
    assert.deepEqual(inUse(ALL_ITEMS, answers), pms);
    const v = buildView(ALL_ITEMS, answers, TODAY, null);
    assert.deepEqual(v, buildView(pms, answers, TODAY, null));
    assert.ok(!v.hidden.some((i) => aif.includes(i)));
    assert.ok(!JSON.stringify(buildBrief(ALL_ITEMS, answers, TODAY, null)).includes("AIF"));
    for (const id of SHARED_IDS) assert.equal(alsoFor(item(id), answers), null, id);
  }
  const page = renderToStaticMarkup(createElement(Calendar, { date: TODAY })).replace(/<[^>]+>/g, " ");
  /* only the firm questions speak of AIFs */
  const rest = FIRM_QUESTIONS.flatMap((q) => [q.question, q.help ?? ""]).reduce((t, words) => t.replace(words, ""), page.replace(/&#x27;/g, "'"));
  assert.doesNotMatch(rest, /AIF/);
});

test("the question offers No, the four kinds, and not sure", () => {
  const q = FIRM_QUESTIONS.find((x) => x.id === "runs-aif")!;
  assert.equal(q.question, "Do you run an AIF?");
  assert.deepEqual(q.options.map((o) => o.value), ["no", ...KINDS, "not-sure"]);
});

/* ── the right category ── */

test("each kind of AIF gets its own duties", () => {
  const has = (id: string) => KINDS.filter((k) => applies(item(id), { "runs-aif": k }));
  const [c1, c2, c3, angel] = KINDS;
  const expected: Record<string, readonly string[]> = {
    "aif-quarterly-report": KINDS, // 21.1: all AIFs
    "aif-annual-investor-report": [c1, c2, angel], // 22(g): Category I and II. An Angel Fund is Category I
    "aif-3-investor-report": [c3], // 22(h)
    "aif-3-nav": [c3], // 23(3)
    "aif-company-limit": [c1, c2], // 15(1)(c); switched off for Angel Funds by 19B(2)
    "aif-3-company-limit": [c3], // 15(1)(d)
    "aif-3-leverage": [c3], // 18(c)
    "aif-3-leverage-report": [c3],
    "aif-borrowing": [c1, c2, angel], // 16(1)(c) and 17(c); 19B(2) leaves 16(1)(c) on
    "aif-co-investment": [c1, c2], // 17A
    "aif-investor-minimum": [c1, c2, c3], // 10(c); switched off by 19B(2)
    "aif-investor-count": [c1, c2, c3], // 10(f); switched off by 19B(2)
    "aif-sponsor-stake": [c1, c2], // 10(d)
    "aif-3-sponsor-stake": [c3], // 10(d), proviso
    "aif-angel-stake": [angel], // 19G(1)
    "aif-equal-rights": [c1, c2, c3], // 20(21); switched off by 19B(2). An Angel Fund has 19G(6) instead
    "aif-angel-offers": [angel], // 19G(2) to (7)
    "aif-extend-tenure": KINDS, // 13(5); 19B(2) leaves 13 on, at the level of the fund
    "aif-launch": [c1, c2, c3], // 12(2); switched off by 19B(2)
    "aif-associate-deals": [c1, c2, c3], // 15(1)(e); switched off by 19B(2)
    "aif-distribution-fee": [c1, c2, angel], // 16.2.3
    "aif-3-distribution-fee": [c3], // 16.2.2
    "aif-angel-accredited-only": [angel],
    "aif-special-situations": [c1],
    "aif-compliance-certificate": KINDS,
    "aif-non-compliance": KINDS,
  };
  for (const [id, kinds] of Object.entries(expected)) assert.deepEqual(has(id), [...kinds], id);
  for (const i of aif) {
    assert.ok(i.title.startsWith("AIF: "), i.id);
    assert.ok(applies(i, { "runs-aif": "not-sure" }), i.id);
    assert.ok(has(i.id).length > 0, i.id);
  }
});

test("the mistakes found in the review stay corrected", () => {
  /* 12(1), proviso: the first scheme pays no scheme fee */
  for (const id of ["aif-launch", "aif-launch-direct"]) assert.match(item(id).duty, /first scheme pays no scheme fee/, id);
  /* 23.1.1 and 23.3.2: before the vote for a dissolution period, after it for handing over. 23.8.2: the report goes on the portal */
  const unsold = item("aif-unsold-investments");
  assert.deepEqual(unsold.steps.map((s) => s.id), ["bid", "consent", "bid-after", "exit", "sebi", "hand-over", "report"]);
  assert.equal(unsold.filing![0].kind, "named");
  /* 20.5.1(a)(ii), II */
  assert.match(item("aif-due-diligence").duty, /associate of the manager or sponsor/);
  /* 19G(6) */
  assert.match(item("aif-angel-offers").duty, /follows what they paid into it/);
});

/* ── dates ── */

test("reports of an AIF come back on the right days", () => {
  /* 15 calendar days after June, September and December. None for March: 21.1.2 */
  assert.deepEqual(dues("aif-quarterly-report", "2026-07-01", "2027-07-31"), ["2026-07-15", "2026-10-15", "2027-01-15", "2027-07-15"]);
  /* 30 calendar days after 31 March */
  for (const id of ["aif-annual-report", "aif-test-report", "aif-retained-money-report"]) assert.deepEqual(dues(id, "2027-01-01", "2028-05-31"), ["2027-04-30", "2028-04-30"], id);
  /* 6 months after 31 March: 30 September */
  assert.deepEqual(dues("aif-ppm-audit", "2027-01-01", "2027-12-31"), ["2027-09-30"]);
  /* 45 days after 30 September: 31 in October and 14 in November. And 31 October for March */
  assert.deepEqual(dues("aif-benchmark-september", "2027-01-01", "2027-12-31"), ["2027-11-14"]);
  assert.deepEqual(dues("aif-benchmark-march", "2027-01-01", "2027-12-31"), ["2027-10-31"]);
  /* 180 days after 31 March: 30+31+30+31+31 = 153 to the end of August, and 27 more */
  assert.deepEqual(dues("aif-annual-investor-report", "2027-01-01", "2027-12-31"), ["2027-09-27"]);
  /* 60 days after 31 December: 31+28 = 59 to the end of February, and one more. After 31 March: 30+30 */
  assert.deepEqual(dues("aif-3-investor-report", "2027-01-01", "2027-06-30"), ["2027-03-01", "2027-05-30"]);
  assert.deepEqual(dues("aif-complaints-data", "2027-01-01", "2027-04-30"), ["2027-01-07", "2027-04-07"]);
  assert.deepEqual(dues("aif-tax-statement-department", "2027-01-01", "2027-12-31"), ["2027-06-15"]);
  assert.deepEqual(dues("aif-tax-statement-investors", "2027-01-01", "2027-12-31"), ["2027-06-30"]);
  assert.deepEqual(dues("aif-compliance-certificate", TODAY, "2030-12-31"), ["2027-01-01"]);
  assert.deepEqual(dues("aif-angel-accredited-only", TODAY, "2030-12-31"), ["2027-03-31"]);
});

test("a report says which period it covers", () => {
  const covers = (id: string, from: string) => datesFor(item(id), from, "2028-12-31", null)[0].covers;
  assert.equal(covers("aif-quarterly-report", "2027-01-01"), "quarter ending 31 December 2026");
  assert.equal(covers("aif-benchmark-september", "2027-01-01"), "half-year ending 30 September 2027");
  assert.equal(covers("aif-tax-statement-department", "2027-01-01"), "FY 2026-27");
});

test("times that start with an event end on the right day", () => {
  const due = (id: string, day: string) => {
    const d = deadlineAfter(item(id), day, null);
    return "due" in d ? d.due : assert.fail(id);
  };
  /* Monday 4 January 2027. Working days are Monday to Friday */
  const monday = "2027-01-04";
  assert.equal(due("aif-non-compliance", monday), "2027-01-13"); // 7 working days: 5 to 8, 11 to 13
  assert.equal(due("aif-overseas-used", monday), "2027-01-11"); // 5 working days
  assert.equal(due("aif-overseas-sold", monday), "2027-01-07"); // 3
  assert.equal(due("aif-overseas-sold", "2027-01-08"), "2027-01-13"); // 3, from a Friday: Monday to Wednesday
  assert.equal(due("aif-overseas-unused", monday), "2027-01-06"); // 2
  assert.equal(due("aif-3-corpus-breach", monday), "2027-01-06"); // 2
  assert.equal(due("aif-3-leverage-report", "2027-01-08"), "2027-01-11"); // Friday to Monday
  assert.equal(due("aif-convert", monday), "2027-01-19"); // 15 calendar days
  assert.equal(due("aif-control-fee", monday), "2027-01-19");
  assert.equal(due("aif-border-report", monday), "2027-02-03"); // 30: 27 to the end of January, and 3 more
  assert.equal(due("aif-first-close", monday), "2028-01-04"); // 12 months
  assert.equal(due("aif-winding-up", monday), "2028-01-04"); // one year
  /* and 3 months to bring the corpus back up */
  assert.deepEqual(laterDeadlines(item("aif-3-corpus-breach"), monday, null).map((l) => l.due), ["2027-04-04"]);
});

/* ── shared duties ── */

test("a duty for PMS and AIF is in the list once, and says why it binds an AIF too", () => {
  assert.equal(new Set(SHARED_IDS).size, SHARED_IDS.length);
  const yes: FirmAnswers = { "runs-aif": "aif-2" };
  for (const id of SHARED_IDS) {
    const i = item(id);
    assert.ok(!aif.includes(i), id);
    const also = alsoFor(i, yes);
    assert.ok(also, id);
    assert.match(also.text, /^(Also binds|May also bind) your AIF/, id);
    /* either the words of a source, or a question for the officer */
    if (also.source) assert.ok(also.source.quote.length > 10 && also.source.doc in SOURCES, id);
    else assert.ok(also.openQuestion, id);
  }
  /* SEBI applies its KYC, money-laundering and cyber rules to AIFs as a whole (17.6.3 and the cyber framework), so none may be missing.
     The manager's cyber category has a duty of its own, because AIFs have other limits */
  assert.deepEqual(pms.filter((i) => /^(kyc|aml|cyber|cloud)-/.test(i.id) && !i.alsoFor).map((i) => i.id), ["cyber-category"]);
  /* the tax rules count a managed fund as an institution of its own (IT Rules 238(3)) */
  assert.deepEqual(pms.filter((i) => i.id.startsWith("fatca-") && !i.alsoFor).map((i) => i.id), []);
  /* nothing is written twice: no AIF duty for what the shared list covers */
  assert.ok(!aif.some((i) => /KYC|money.laundering|SCORES|FATCA|accessib/i.test(i.title)));
});

test("the rules that SEBI writes only for portfolio managers are not shown as binding an AIF", () => {
  const own = ["MC-2025", "REG-2020", "REG-2026", "DD-2025"];
  for (const i of pms.filter((x) => own.includes(x.sources[0].doc) && x.sources.every((s) => own.includes(s.doc)))) assert.equal(i.alsoFor, undefined, i.id);
});

/* ── where it shows ── */

test("with an AIF, the calendar, the brief and Documents Covered show its duties", () => {
  const answers: FirmAnswers = { "runs-aif": "aif-3" };
  const v = buildView(ALL_ITEMS, answers, TODAY, null);
  const rows = v.windowRows.map((r) => JSON.stringify(r));
  for (const title of ["AIF: The compliance officer must hold the NISM certificate", "AIF: Quarterly Activity Report"]) {
    assert.ok(rows.some((r) => r.includes(title)), title);
    assert.ok(JSON.stringify(buildBrief(ALL_ITEMS, answers, TODAY, null)).includes(title), `brief: ${title}`);
  }
  /* what the answer rules out is listed as hidden, not lost */
  assert.ok(v.hidden.some((i) => i.id === "aif-annual-investor-report"));
  assert.equal(v.counts.total, ALL_ITEMS.length);
  assert.ok(TOPICS.filter((t) => t.title.startsWith("AIF")).length >= 4);
  for (const id of ["sebi-101817", "sebi-105374"]) assert.ok(dutiesOf(DOCUMENTS.find((d) => d.id === id)!).length > 20, id);
});
