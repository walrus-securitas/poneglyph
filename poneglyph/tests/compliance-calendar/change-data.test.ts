/* Proof that the page follows the data. Each test changes test data only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Calendar } from "@/app/compliance-calendar/Calendar";
import { datesFor, deadlineAfter } from "@/lib/compliance-calendar/engine";
import { FACTS } from "@/lib/compliance-calendar/facts";
import { RAW_FIRM_QUESTIONS } from "@/lib/compliance-calendar/firm-questions";
import { RAW_ITEMS, TOPICS } from "@/lib/compliance-calendar/items";
import { RAW_OPEN_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import { planSteps, timingText } from "@/lib/compliance-calendar/plan";
import { fillAll, filler, prepareItems } from "@/lib/compliance-calendar/prepare";
import { finishDays, step, type CalendarItem, type Fact, type FactValue, type Facts, type RawItem } from "@/lib/compliance-calendar/types";
import { withinText } from "@/lib/compliance-calendar/view";
import { RAW_RULES } from "@/lib/rule-lab/rules";
import { RAW_SEARCH_TEXTS } from "@/lib/rule-lab/searches";

const TODAY = "2026-12-23";
const UNTIL = "2032-12-31";
const EVENT = "2027-05-03"; // a Monday, after every new rule has started

/** Everything an item shows, apart from quotes and links. */
const words = (i: CalendarItem) =>
  JSON.stringify([i.title, i.duty, i.onlyIf, i.steps, i.notes, i.change, i.filing, i.periodBasis, i.otherReading?.basis, withinText(i)]);
const dueDates = (i: CalendarItem): string[] => {
  if (i.period.kind !== "after-event") return datesFor(i, TODAY, UNTIL, null).map((e) => e.due);
  const d = deadlineAfter(i, i.endsOn && EVENT > i.endsOn ? i.endsOn : EVENT, null);
  return [d.kind === "date" ? d.due : d.kind === "hours" ? `${d.hours} hours` : d.kind];
};
const stepDates = (i: CalendarItem) => {
  const due = dueDates(i)[0];
  return /^\d{4}/.test(due ?? "") ? [...planSteps(i, { deadline: due }, TODAY, null).values()].map((s) => s.date) : [];
};

/** The same rule list with a different period for one rule. */
function withPeriod(id: string, change: (n: number) => number): RawItem[] {
  return RAW_ITEMS.map((i) => {
    if (i.id !== id) return i;
    const p = i.period;
    if ("amount" in p) return { ...i, period: { ...p, amount: change(p.amount) } };
    if ("day" in p) return { ...i, period: { ...p, day: change(p.day) } };
    return i;
  });
}
const counted = RAW_ITEMS.filter((i) => "amount" in i.period || "day" in i.period);
const before = prepareItems(RAW_ITEMS);
const find = (list: readonly CalendarItem[], id: string) => list.find((i) => i.id === id)!;

test("change one rule's period: its deadline, its step dates and its text all change", () => {
  assert.ok(counted.length >= 25);
  let withText = 0;
  for (const raw of counted) {
    /* five shorter, or double when it is too short for that */
    const after = prepareItems(withPeriod(raw.id, (n) => (n > 6 ? n - 5 : n * 2)));
    const [a, b] = [find(before, raw.id), find(after, raw.id)];
    assert.notDeepEqual(dueDates(b), dueDates(a), `${raw.id}: deadline`);
    if (stepDates(a).length) assert.notDeepEqual(stepDates(b), stepDates(a), `${raw.id}: steps`);
    /* its own words follow, if they mention the period */
    if (/\{period/.test(JSON.stringify([raw.title, raw.duty, raw.steps, raw.notes, raw.change, raw.periodBasis]))) {
      withText++;
      assert.notEqual(words(b), words(a), `${raw.id}: text`);
    }
  }
  assert.ok(withText >= 10);
});

test("example: SEBI changes the monthly report from 7 to 5 working days", () => {
  const [a, b] = [before, prepareItems(withPeriod("monthly-report", () => 5))].map((l) => find(l, "monthly-report"));
  assert.deepEqual([dueDates(a)[0], dueDates(b)[0]], ["2027-01-11", "2027-01-07"]);
  assert.deepEqual([stepDates(a).at(-1), stepDates(b).at(-1)], ["2027-01-08", "2027-01-06"]);
});

test("example: SEBI changes the KRA upload from 3 to 2 working days", () => {
  const [a, b] = [before, prepareItems(withPeriod("kyc-upload-kra", () => 2))];
  const [x, y] = [a, b].map((l) => find(l, "kyc-upload-kra"));
  /* from Monday 3 May 2027 */
  assert.deepEqual([dueDates(x), dueDates(y)], [["2027-05-06"], ["2027-05-05"]]);
  assert.match(x.duty, /within 3 working days/);
  assert.match(y.duty, /within 2 working days/);
  /* and so does every other duty that mentions it */
  const others = (l: CalendarItem[]) => l.filter((i) => i.id !== "kyc-upload-kra" && /3 working days?/.test(words(i))).map((i) => i.id);
  assert.ok(others(a).includes("kyc-outside-india"));
  assert.ok(!others(b).includes("kyc-outside-india"));
});

test("change any date, limit or period in facts.ts: something on the page changes", () => {
  const other = (v: FactValue): FactValue => {
    switch (v.kind) {
      case "date": return { ...v, date: `${v.date.slice(0, 8)}11` };
      case "day": return { ...v, month: 6, day: 30 };
      case "period": return { ...v, amount: v.amount + 1 };
      case "money": return { ...v, rupees: v.rupees * 2 };
      case "percent": return { ...v, percent: v.percent + 1 };
      case "count": return { ...v, count: v.count + 1 };
      case "share": return v; // worked out from two others, tested below
    }
  };
  const page = (facts: Facts) => {
    const items = prepareItems(RAW_ITEMS, facts);
    const fill = filler(items, facts);
    return JSON.stringify([items, fillAll(RAW_FIRM_QUESTIONS, fill), fillAll(RAW_OPEN_QUESTIONS, fill), fillAll(RAW_RULES, fill), fillAll(RAW_SEARCH_TEXTS, fill)]);
  };
  const now = page(FACTS);
  for (const [id, fact] of Object.entries(FACTS) as [string, Fact][]) {
    if (fact.value.kind === "share") continue;
    assert.notEqual(page({ ...FACTS, [id]: { ...fact, value: other(fact.value) } }), now, `${id} is never used`);
  }
  const net = { ...FACTS, "minimum-net-worth": { ...FACTS["minimum-net-worth"], value: { kind: "money", rupees: 100_000_000 } as const } };
  assert.match(find(prepareItems(RAW_ITEMS, net), "liquid-assets").duty, /On Rs 10 crore that is Rs 1 crore\./);
});

test("change a rule's start date: the old version ends the day before, and the warning day moves", () => {
  const facts = { ...FACTS, "regs-2026-start": { ...FACTS["regs-2026-start"], value: { kind: "date", date: "2027-07-01" } as const } };
  const items = prepareItems(RAW_ITEMS, facts);
  assert.equal(find(items, "material-change-current").endsOn, "2027-06-30");
  assert.match(find(items, "material-change-current").title, /until 30 June 2027/);
  assert.deepEqual(dueDates(find(items, "liquid-assets")), ["2028-06-30"]);
});

/* ── a made-up duty ── */

const MADE_UP: RawItem = {
  id: "made-up-duty",
  title: "Made-up lantern report",
  type: "Regular filing",
  duty: "Send the made-up lantern report within {period} of month end.",
  sources: [{ doc: "MC-2025", paragraph: "99.9", quote: "made-up words, for this test only" }],
  period: { kind: "after-period-end", every: "month", amount: 12, unit: "calendar days" },
  startsOn: null,
  appliesTo: { who: "Every PMS firm", decidedBy: null },
  steps: [step("send", "Send the lantern report", "Compliance officer", "Receipt", [], "Required by SEBI")],
  timing: { send: finishDays(1) },
  filing: [{ kind: "not-confirmed" }],
  label: "Required by SEBI",
  status: "Checked against official text",
};

const html = (topics: Parameters<typeof Calendar>[0]["topics"], date = TODAY) =>
  renderToStaticMarkup(createElement(Calendar, { topics, date })).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

test("a made-up duty added to the data appears on the page, with no code change", () => {
  const items = prepareItems([...RAW_ITEMS, MADE_UP]);
  const made = find(items, "made-up-duty");
  assert.equal(made.duty, "Send the made-up lantern report within 12 calendar days of month end.");
  assert.deepEqual(datesFor(made, TODAY, "2027-02-28", null).map((e) => e.due), ["2027-01-12", "2027-02-12"]);
  assert.equal(timingText(made, made.steps[0]), "Finish by: 1 working day before the deadline");

  const plain = html(TOPICS);
  const added = html([...TOPICS, { title: "Made-up topic", items: [made] }]);
  assert.ok(!plain.includes("Made-up lantern report"));
  assert.match(added, /12 January 2027 Tuesday, in 20 days Made-up lantern report December 2026 report/);
  /* the number of deadlines at the top is counted, so it goes up by the two new ones */
  const top = (page: string) => Number(page.match(/(\d+) deadlines? in the next/)![1]);
  assert.equal(top(added), top(plain) + 2);
});
