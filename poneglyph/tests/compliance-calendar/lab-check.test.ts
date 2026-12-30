/* The checker behind all three Rule Lab tools. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { check, evaluate, fieldsIn } from "@/lib/rule-lab/check";
import { LAB_RULES, RAW_RULES } from "@/lib/rule-lab/rules";
import { OPEN_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { FIELDS } from "@/lib/rule-lab/fields";
import type { CaseFacts, CheckResult, Cond, LabRule } from "@/lib/rule-lab/types";

const CAL = { label: "Weekends only", from: "2020-01-01", to: "2030-12-31", holidays: [] };
const OLD = "2027-03-31";
const NEW = "2027-04-01";
const run = (subjects: LabRule["subject"][], facts: CaseFacts, on = OLD, rules = LAB_RULES) => check(rules.filter((r) => subjects.includes(r.subject)), facts, on, CAL);

test("yes, no and not known are kept apart", () => {
  const big: Cond = { more: ["amount", { fact: "minimum-investment" }] };
  assert.deepEqual(evaluate(big, { amount: 6_000_000 }, CAL), { value: true, missing: [] });
  assert.deepEqual(evaluate(big, { amount: 5_000_000 }, CAL), { value: false, missing: [] });
  assert.deepEqual(evaluate(big, {}, CAL), { value: null, missing: ["amount"] });
  assert.equal(evaluate({ not: big }, {}, CAL).value, null);
  assert.equal(evaluate({ any: [big, { field: "service", is: "advice" }] }, { service: "advice" }, CAL).value, true);
  assert.equal(evaluate({ all: [big, { field: "service", is: "advice" }] }, { service: "prim" }, CAL).value, false);
  assert.equal(evaluate({ all: [big, { field: "service", is: "advice" }] }, { service: "advice" }, CAL).value, null);
});

test("half-typed or impossible answers count as missing", () => {
  const c: Cond = { less: ["amount", { fact: "minimum-investment" }] };
  for (const amount of ["", "abc", Number.NaN, -5, Number.POSITIVE_INFINITY]) assert.equal(evaluate(c, { amount }, CAL).value, null, String(amount));
  assert.equal(evaluate({ before: ["invested-on", { fact: "regs-2020-start" }] }, { "invested-on": "2019-02-30" }, CAL).value, null);
  assert.equal(evaluate({ field: "service", is: "advice" }, { service: "something else" }, CAL).value, null);
});

test("one rupee under the minimum is a breach, exactly the minimum is not", () => {
  const base = { service: "discretionary", payment: "first", accredited: "no" };
  assert.equal(run(["minimum"], { ...base, amount: 4_999_999 }).verdict, "Breach");
  assert.equal(run(["minimum"], { ...base, amount: 5_000_000 }).verdict, "No breach found in these checks");
});

test("a blank answer never gives 'No breach', even when an exception already applies", () => {
  const exempt = { service: "discretionary", payment: "first", accredited: "yes", "accredited-terms": "yes" };
  const r = run(["minimum"], exempt);
  assert.equal(r.verdict, "Cannot decide (information missing)");
  assert.deepEqual(r.missing, ["Amount of this payment"]);
  assert.equal(run(["minimum"], { ...exempt, amount: 2_000_000 }).verdict, "No breach found in these checks");
});

test("accredited investors are exempt only with the disclosures and terms in place", () => {
  const base = { service: "discretionary", payment: "first", amount: 2_000_000, accredited: "yes" };
  assert.equal(run(["minimum"], { ...base, "accredited-terms": "no" }).verdict, "Breach");
  assert.equal(run(["minimum"], base).verdict, "Cannot decide (information missing)");
});

test("co-investment: the circular lifts its own fee rules, the ban in the Regulations stays", () => {
  const facts = { service: "co-investment", "fee-when": "before-service" };
  for (const on of [OLD, NEW]) {
    const both = run(["fee"], facts, on);
    assert.deepEqual([both.verdict, both.questions], ["Breach", []], on);
    assert.ok(both.results.find((r) => r.rule.id === "fee-circular")!.exempt, on);
    assert.equal(run(["fee"], facts, on, LAB_RULES.filter((r) => r.id !== "fee-regulation")).verdict, "No breach found in these checks", on);
  }
});

test("offshore fund work: the fee ban binds until the 2026 Regulations start", () => {
  const facts = { service: "offshore", "fee-when": "before-service" };
  /* 2020 Regulations 20 lists what is lifted, and 22(11) is not on the list */
  assert.deepEqual(run(["fee"], facts, OLD).results.map((r) => r.verdict), ["Breach", "Breach"]);
  assert.equal(run(["fee"], facts, NEW).verdict, "No breach found in these checks");
});

test("late by a count without holidays is not called a breach", () => {
  const facts = { "changed-on": "2026-02-02", "told-sebi-on": "2026-02-12", "told-clients-on": "2026-02-10" };
  const outside = { ...CAL, to: "2026-01-31" };
  const rules = LAB_RULES.filter((r) => r.subject === "change-filing");
  assert.equal(check(rules, facts, OLD, CAL).verdict, "Breach");
  const r = check(rules, facts, OLD, outside);
  assert.equal(r.verdict, "Cannot decide (information missing)");
  assert.match(r.missing.join(), /holiday list/i);
  assert.equal(check(rules, { ...facts, "told-sebi-on": "2026-02-11" }, OLD, outside).verdict, "No breach found in these checks");
});

test("the numbers used are shown with their source", () => {
  const r = run(["minimum"], { service: "discretionary", payment: "first", accredited: "no", amount: 4_000_000 });
  const n = r.results.flatMap((x) => x.numbers).map((x) => `${x.label}: ${x.text}`);
  assert.ok(n.includes("Amount of this payment: Rs 40 lakh"), n.join(" | "));
  assert.ok(n.some((x) => /^Limit in the 2020 Regulations, 23\(2\): Rs 50 lakh$/.test(x)), n.join(" | "));
  const odd = run(["minimum"], { service: "discretionary", payment: "first", accredited: "no", amount: 4_999_999 });
  assert.ok(odd.results.flatMap((x) => x.numbers).some((x) => x.text === "Rs 49,99,999"), "a rupee short must not be rounded up");
});

test("guidance alone never gives a breach, only a question", () => {
  const r = run(["withdrawal"], { service: "discretionary", accredited: "no", closing: "no", value: 6_000_000, "take-out": 2_000_000 });
  assert.equal(r.verdict, "Needs officer decision");
  assert.deepEqual(r.questions, [37]);
  assert.match(r.results[0].why, /guidance, not a rule/);
});

test("no rule at all gives no result, not 'No breach'", () => {
  assert.equal(check([], {}, OLD, CAL).verdict, null);
});

/* ── fees, client money and permissions ──
   Worked out from Master Circular 6.1.3.4, 6.1.3.6, 6.1.3.9, 6.1.4, 2.2.2 and
   2.2.3, and from regulations 23(7), 24(13), 24(14) and 24(16) of 2020 and
   16(11), 17(3)(d) to (g) of 2026. */
const verdicts = (r: CheckResult) => r.results.map((x) => [x.rule.id, x.verdict[0], x.question]);

test("performance fee: only above the high water mark, and not on money the client added", () => {
  const fee = (gain: number, value: number, term: number, ever: number, more: CaseFacts = {}) =>
    run(["performance-fee"], { service: "discretionary", "fee-gain": gain, "fee-value": value, "mark-term": term, "mark-ever": ever, "added-as-gain": "no", ...more });
  /* SEBI's example: 50, then 60, then 55, then 65. The last fee is on 5, not on 10 */
  assert.equal(fee(5, 65, 60, 60).verdict, "No breach found in these checks");
  assert.equal(fee(10, 65, 60, 60).verdict, "Breach");
  assert.equal(fee(1, 55, 60, 60).verdict, "Breach");
  /* renewed at 55: the count from there allows 10, the old mark only 5 */
  assert.deepEqual([fee(10, 65, 55, 60).verdict, fee(10, 65, 55, 60).questions], ["Needs officer decision", [49]]);
  assert.equal(fee(5, 65, 55, 60).verdict, "No breach found in these checks");
  assert.equal(fee(11, 65, 55, 60).verdict, "Breach");
  assert.equal(fee(5, 65, 60, 60, { "added-as-gain": "yes" }).verdict, "Breach");
  for (const service of ["advice", "co-investment"]) assert.ok(fee(10, 65, 60, 60, { service }).results.every((r) => r.exempt), service);
});

test("exit load: 3%, 2% and 1% in the first three years, then nothing", () => {
  const load = (percent: number, year: string, joined = year, more: CaseFacts = {}) =>
    run(["exit-charge"], { service: "discretionary", "large-accredited": "no", "load-percent": percent, "load-year": year, "load-year-joined": joined, ...more });
  for (const [year, most] of [["first", 3], ["second", 2], ["third", 1]] as const) {
    assert.equal(load(most, year).verdict, "No breach found in these checks", year);
    assert.equal(load(most + 0.1, year).verdict, "Breach", year);
  }
  assert.equal(load(0.1, "later").verdict, "Breach");
  assert.deepEqual(load(3, "first", "later").questions, [49]);
  assert.equal(load(5, "later", "later", { "large-accredited": "yes" }).verdict, "No breach found in these checks");
  assert.equal(load(5, "later", "later", { service: "co-investment" }).verdict, "No breach found in these checks");
});

test("charges by associates: 20% each and no dearer than others; two fees on one sum go to the officer", () => {
  const own = (paid: number, rate = "same", two = "no", on = OLD) =>
    run(["own-charges"], { service: "discretionary", "service-charges": 1000, "paid-associate": paid, "associate-rate": rate, "two-fees": two }, on);
  assert.equal(own(200).verdict, "No breach found in these checks");
  assert.equal(own(201).verdict, "Breach");
  assert.equal(own(1, "higher").verdict, "Breach");
  for (const on of [OLD, NEW]) assert.deepEqual([own(0, "same", "yes", on).verdict, own(0, "same", "yes", on).questions], ["Needs officer decision", [50]]);
});

test("client money: apart from the firm's money, never for another client", () => {
  const money = (more: CaseFacts, on = OLD) => run(["client-money"], { "kept-in": "bank", "kept-with": "clients", "pays-for": "own", waited: "days", ...more }, on);
  for (const on of [OLD, NEW]) {
    assert.equal(money({}, on).verdict, "No breach found in these checks");
    assert.equal(money({ "kept-with": "firm" }, on).verdict, "Breach");
    assert.equal(money({ "pays-for": "another" }, on).verdict, "Breach");
    assert.deepEqual(money({ "kept-in": "liquid-fund", waited: "quarter" }, on).questions, [52]);
  }
  /* the disagreement is about whose money is in the fund, and must not soften another breach */
  for (const on of [OLD, NEW]) assert.equal(money({ "kept-in": "liquid-fund", "pays-for": "another" }, on).verdict, "Breach", on);
  const mixed = { "kept-in": "liquid-fund", "kept-with": "firm" };
  assert.deepEqual(verdicts(money({ ...mixed, "pays-for": "another" }, NEW)).find(([id]) => id === "one-client-for-another"), ["one-client-for-another", "B", null]);
  assert.equal(money(mixed, OLD).verdict, "Breach");
  assert.deepEqual([money(mixed, NEW).verdict, money(mixed, NEW).questions], ["Needs officer decision", [51]]);
});

test("permissions: lending needs one in writing, an off-market move needs one each time, new terms need a yes", () => {
  const may = (what: string, how: string, on = OLD) => run(["permission"], { service: "discretionary", "large-accredited": "no", "permission-for": what, "permission-how": how }, on);
  for (const on of [OLD, NEW]) {
    assert.deepEqual(["none", "general", "each-time"].map((h) => may("lending", h, on).verdict![0]), ["B", "N", "N"], on);
    assert.deepEqual(["none", "general", "each-time"].map((h) => may("off-market", h, on).verdict![0]), ["B", "B", "N"], on);
    assert.deepEqual(["none", "each-time"].map((h) => may("new-terms", h, on).verdict![0]), ["B", "N"], on);
    assert.equal(may("lending", "general", on).results.length, 1);
  }
  assert.deepEqual(verdicts(may("lending", "")), [["lending-permission", "C", null]]);
});

/* ── the rule list ── */

test("every rule names a duty in the calendar, a quote for each source, and real questions", () => {
  const numbers = OPEN_QUESTIONS.map((q) => q.number);
  assert.equal(new Set(LAB_RULES.map((r) => r.id)).size, LAB_RULES.length);
  for (const r of LAB_RULES) {
    assert.ok(ALL_ITEMS.some((i) => i.id === r.duty), r.id);
    assert.ok(r.sources.length > 0, r.id);
    for (const s of [...r.sources, ...(r.exceptions ?? []).map((e) => e.source)]) assert.ok(s.quote.length > 12 && s.paragraph, `${r.id} ${s.paragraph}`);
    for (const u of r.unclear ?? []) assert.ok(numbers.includes(u.question), `${r.id} ${u.question}`);
    for (const e of r.exceptions ?? []) {
      if (e.question) assert.ok(numbers.includes(e.question), r.id);
      const other = LAB_RULES.find((x) => x.id === e.against);
      assert.equal(!!other, !!e.question, `${r.id}: a question about two sources names the other rule`);
      if (other) assert.equal(other.subject, r.subject, r.id);
    }
    if (r.strength === "guidance") assert.ok(r.question && numbers.includes(r.question), r.id);
    for (const f of fieldsIn(r)) assert.ok(FIELDS[f], `${r.id} ${f}`);
  }
});

test("texts in the rules take their numbers from the facts", async () => {
  const { typedIn } = await import("./scan");
  for (const r of RAW_RULES) {
    for (const t of [r.name, r.says, r.fix, ...(r.exceptions ?? []).map((e) => e.why)]) assert.deepEqual(typedIn(t.replace(/\{[^}]*\}/g, "")), [], `${r.id}: ${t}`);
  }
  assert.doesNotMatch(JSON.stringify(LAB_RULES.map((r) => [r.name, r.says, r.fix])), /\{[a-z]/);
});

test("no rule, limit or date is typed into the Rule Lab's code", async () => {
  const { scanCode, otherNumbers } = await import("./scan");
  const root = process.env.CALENDAR_ROOT ?? process.cwd();
  const DATA = ["rules.ts", "aif.ts", "fields.ts", "sample-cases.ts", "actions.ts", "searches.ts"];
  const files = ["lib/rule-lab", "app/rule-lab"].flatMap((d) => readdirSync(join(root, d)).filter((f) => !DATA.includes(f)).map((f) => `${d}/${f}`));
  assert.ok(files.length >= 5);
  const names = [...ALL_ITEMS.map((i) => i.id), ...LAB_RULES.map((r) => r.id)];
  for (const f of files) {
    const code = readFileSync(join(root, f), "utf8");
    assert.deepEqual(scanCode(code, names), [], f);
    if (f.startsWith("lib")) assert.deepEqual(otherNumbers(code), [], f);
  }
});

test("on any one day only one version of the Regulations is used", () => {
  for (const [on, no] of [[OLD, "REG-2026"], [NEW, "REG-2020"]] as const) {
    const r = run(["minimum", "fee", "agreement", "consent", "limits"], { service: "discretionary" }, on);
    assert.ok(r.results.length > 5);
    for (const x of r.results) for (const s of x.sources) assert.notEqual(s.doc, no, `${x.rule.id} on ${on}`);
  }
});
