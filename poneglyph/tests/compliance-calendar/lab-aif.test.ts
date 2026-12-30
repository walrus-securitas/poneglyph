/* The AIF checks in Rule Lab. The expected results were worked out by hand from
   the AIF Regulations and the Master Circular, before the code was run. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RuleLab } from "@/app/rule-lab/RuleLab";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { ACTIONS, EXAMPLES, isAifAction, type ActionId } from "@/lib/rule-lab/actions";
import { AIF_TOPICS } from "@/lib/rule-lab/aif";
import { explore, findAll, findForAif, forPage } from "@/lib/rule-lab/finder";
import { replayAifTopics, replayTopics } from "@/lib/rule-lab/replay";
import { LAB_RULES } from "@/lib/rule-lab/rules";
import { AIF_SEARCHES } from "@/lib/rule-lab/searches";
import { tryAction } from "@/lib/rule-lab/stop";
import { forAif, type CaseFacts } from "@/lib/rule-lab/types";

const L = 100_000;
const CR = 10_000_000;
const TODAY = "2026-12-25";
const WORD: Record<string, string> = { B: "Breach", N: "No breach found in these checks", O: "Needs officer decision", C: "Cannot decide (information missing)" };
type Row = readonly [string, CaseFacts, string, on?: string];
const table = (action: ActionId, base: CaseFacts, rows: readonly Row[]) => {
  for (const [name, facts, expected, on = TODAY] of rows) test(`${action}: ${name}`, () => assert.equal(tryAction(action, { ...base, ...facts }, on).verdict, WORD[expected]));
};

/* 10(c): one crore; 25 lakh for employees and directors; not for accredited investors */
table("aif-accept", { "aif-kind": "aif-2", "aif-investor": "other", "aif-commits": 1 * CR }, [
  ["exactly one crore", {}, "N"],
  ["one rupee less", { "aif-commits": 1 * CR - 1 }, "B"],
  ["the same in Category I", { "aif-kind": "aif-1", "aif-commits": 1 * CR - 1 }, "B"],
  ["the same in Category III", { "aif-kind": "aif-3", "aif-commits": 1 * CR - 1 }, "B"],
  ["an employee with 25 lakh", { "aif-investor": "staff", "aif-commits": 25 * L }, "N"],
  ["an employee with one rupee less", { "aif-investor": "staff", "aif-commits": 25 * L - 1 }, "B"],
  ["an accredited investor with one lakh", { "aif-investor": "accredited", "aif-commits": 1 * L }, "N"],
  ["a special kind of fund is for the officer", { "aif-kind": "aif-special" }, "O"],
  ["an amount left blank", { "aif-commits": "" }, "C"],
]);

test("an accredited investor is let through by name, with the source", () => {
  const [r] = tryAction("aif-accept", { "aif-kind": "aif-2", "aif-investor": "accredited", "aif-commits": 1 * L }, TODAY).results;
  assert.match(r.why, /does not apply to an accredited investor/);
  assert.ok(r.sources.some((s) => s.paragraph.startsWith("10(c), second")));
});

/* 8.1.1, 8.1.2 and 19D(1): funds of up to 10 September 2025 may take others until 31 March 2027 */
table("aif-accept", { "aif-kind": "aif-angel", "aif-registered": "older", "aif-investor": "other", "aif-key-person": "no" }, [
  ["Angel Fund: an older fund today", {}, "N"],
  ["Angel Fund: an older fund on the last day", {}, "N", "2027-03-31"],
  ["Angel Fund: an older fund one day later", {}, "B", "2027-04-01"],
  ["Angel Fund: a newer fund today", { "aif-registered": "newer" }, "B"],
  ["Angel Fund: a newer fund later", { "aif-registered": "newer" }, "B", "2027-04-01"],
  ["Angel Fund: an accredited investor", { "aif-registered": "newer", "aif-investor": "accredited" }, "N", "2027-04-01"],
  ["Angel Fund: its own key manager", { "aif-registered": "newer", "aif-investor": "staff", "aif-key-person": "yes" }, "N", "2027-04-01"],
  ["Angel Fund: an employee who is no key manager", { "aif-investor": "staff" }, "B", "2027-04-01"],
  ["Angel Fund: status not known", { "aif-investor": "" }, "C"],
]);

/* 15(1)(c) and (d): 25%, 10%, and for large value funds 50% and 20%. 15(1)(e): 75% approval */
const invest = { "aif-kind": "aif-2", "aif-large": "no", "aif-related": "no", "aif-investable": 100 * CR, "aif-held": 0 };
table("aif-invest", invest, [
  ["Category II: exactly 25%", { "aif-buying": 25 * CR }, "N"],
  ["Category II: one rupee more", { "aif-buying": 25 * CR + 1 }, "B"],
  ["Category II: what is already there counts", { "aif-held": 20 * CR, "aif-buying": 6 * CR }, "B"],
  ["Category I: one rupee more", { "aif-kind": "aif-1", "aif-buying": 25 * CR + 1 }, "B"],
  ["Category II large value fund: exactly 50%", { "aif-large": "yes", "aif-buying": 50 * CR }, "N"],
  ["Category II large value fund: one rupee more", { "aif-large": "yes", "aif-buying": 50 * CR + 1 }, "B"],
  ["Category III: exactly 10%", { "aif-kind": "aif-3", "aif-buying": 10 * CR }, "N"],
  ["Category III: one rupee more", { "aif-kind": "aif-3", "aif-buying": 10 * CR + 1 }, "B"],
  ["Category III large value fund: exactly 20%", { "aif-kind": "aif-3", "aif-large": "yes", "aif-buying": 20 * CR }, "N"],
  ["Category III large value fund: one rupee more", { "aif-kind": "aif-3", "aif-large": "yes", "aif-buying": 20 * CR + 1 }, "B"],
  ["an associate without approval", { "aif-buying": 1 * CR, "aif-related": "yes", "aif-approval": "no" }, "B"],
  ["an associate with approval", { "aif-buying": 1 * CR, "aif-related": "yes", "aif-approval": "yes" }, "N"],
  ["an associate, approval not known", { "aif-buying": 1 * CR, "aif-related": "yes" }, "C"],
  ["a special kind of fund is for the officer", { "aif-kind": "aif-special", "aif-buying": 1 * CR }, "O"],
  ["more held than there is to invest", { "aif-held": 101 * CR, "aif-buying": 1 }, "B"],
]);

/* 19F(2): ten lakh to 25 crore. 19F(4): no associates */
table("aif-invest", { "aif-kind": "aif-angel", "aif-related": "no", "aif-held": 0 }, [
  ["Angel Fund: exactly ten lakh", { "aif-buying": 10 * L }, "N"],
  ["Angel Fund: one rupee less", { "aif-buying": 10 * L - 1 }, "B"],
  ["Angel Fund: exactly 25 crore in all", { "aif-held": 20 * CR, "aif-buying": 5 * CR }, "N"],
  ["Angel Fund: one rupee more", { "aif-held": 20 * CR, "aif-buying": 5 * CR + 1 }, "B"],
  ["Angel Fund: an associate, whatever investors say", { "aif-buying": 1 * CR, "aif-related": "yes", "aif-approval": "yes" }, "B"],
]);

/* 7.2.3: a NAV of 100 crore allows 200 crore of exposure, SEBI's own example */
table("aif-trade", { "aif-net-assets": 100 * CR }, [
  ["exactly two times", { "aif-exposure": 200 * CR }, "N"],
  ["one rupee more", { "aif-exposure": 200 * CR + 1 }, "B"],
  ["exposure not known", {}, "C"],
]);

test("each AIF check names an AIF duty, and its made-up actions reach a breach and a pass", () => {
  const ids = new Set(ALL_ITEMS.filter((i) => i.appliesTo.decidedBy?.question === "runs-aif").map((i) => i.id));
  const mine = LAB_RULES.filter(forAif);
  for (const r of mine) assert.ok(ids.has(r.duty), `${r.id}: ${r.duty}`);
  const results = EXAMPLES.filter((e) => isAifAction(e.action)).map((e) => tryAction(e.action, e.answers, TODAY).verdict);
  assert.deepEqual(results, [WORD.B, WORD.N, WORD.B, WORD.B, WORD.B]);
  assert.ok(!tryAction("aif-trade", { "aif-net-assets": 1, "aif-exposure": 1 }, "2027-06-01").mayChange, "the PMS Regulations do not change AIF rules");
});

test("replay: what changes for an Angel Fund after 31 March 2027", () => {
  const [t] = replayAifTopics();
  assert.equal(t.startsOn, "2027-04-01");
  assert.deepEqual(t.replays.map((r) => [r.old.verdict, r.new.verdict, r.changed]), [
    [WORD.N, WORD.B, true], [WORD.N, WORD.N, false], [WORD.N, WORD.B, true], [WORD.B, WORD.B, false], [WORD.N, WORD.N, false], [WORD.C, WORD.C, false],
  ]);
  assert.ok(t.replays[0].timeline.some((x) => x.date === "2027-04-01"));
  assert.ok(!t.replays[0].timeline.some((x) => /2026 Regulations/.test(x.text)));
  assert.ok(!replayTopics().some((x) => AIF_TOPICS.some((a) => a.id === x.id)), "the PMS replay stays as it was");
});

test("finder: three companies of one group pass, each within its own limit", () => {
  const [s] = AIF_SEARCHES;
  assert.deepEqual(explore(s, TODAY, { maxSteps: 2 }).findings, [], "two companies make 50%, which is not more than half");
  const f = explore(s, TODAY, { maxSteps: 3 });
  assert.equal(f.findings.length, 1);
  /* 20 crore, 25% each: 5 + 5 + 2.5 crore */
  assert.match(f.findings[0].end, /Rs 12\.5 crore of Rs 20 crore, or 62\.5%/);
  assert.deepEqual(f.closed.map((c) => c.rule.id), ["aif-company"], "more in one company is stopped");
  const { unchecked, duties, unclear } = findForAif();
  assert.equal(duties.length - unchecked.length, new Set(LAB_RULES.filter(forAif).map((r) => r.duty)).size);
  assert.deepEqual(unclear.map((q) => q.number), [53, 54, 56]);
  assert.ok(!findAll().unclear.some((q) => unclear.includes(q)));
});

test("the page is the PMS page until the firm says that it runs an AIF", () => {
  const page = () => renderToStaticMarkup(createElement(RuleLab, { found: forPage() }));
  const words = [...ACTIONS.filter((a) => isAifAction(a.id)).map((a) => a.title), ...AIF_TOPICS.map((t) => t.title), ...AIF_SEARCHES.map((s) => s.title), "AIF duties without an automatic check", "AIF: Other unclear wording"];
  const before = page();
  for (const w of words) assert.ok(!before.includes(w), w);
  assert.match(before, /Do you run an AIF\?/);
  assert.equal(forPage().notCovered.rules.filter((n) => /AIF|Angel|Category/.test(n)).length, 0);
});
