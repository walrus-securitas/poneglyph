/* Stop button. Expected answers were worked out by hand from the sources,
   before the code. Amounts are in rupees; L is one lakh. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { addCalendarDays } from "@/lib/compliance-calendar/dates";
import { EARLIEST_DATE, LATEST_DATE } from "@/lib/compliance-calendar/settings";
import { ACTIONS, EXAMPLES, RAW_ACTIONS } from "@/lib/rule-lab/actions";
import { fieldsIn } from "@/lib/rule-lab/check";
import { FIELDS } from "@/lib/rule-lab/fields";
import { LAB_RULES } from "@/lib/rule-lab/rules";
import { fieldsToAsk, MODES, outcome, readTyped, STOP_WORD, tryAction, type ActionId } from "@/lib/rule-lab/stop";
import { VERDICTS, type CaseFacts } from "@/lib/rule-lab/types";
import { typedIn } from "./scan";

const L = 100_000;
const OLD = "2027-03-31"; // last day of the 2020 Regulations
const NEW = "2027-04-01"; // first day of the 2026 Regulations
const LETTER = { Breach: "B", "Needs officer decision": "O", "Cannot decide (information missing)": "C", "No breach found in these checks": "N" } as const;

type Row = [what: string, facts: CaseFacts, old: string, now: string];
function table(action: ActionId, base: CaseFacts, rows: Row[]) {
  for (const [what, facts, old, now] of rows) {
    test(`${action}: ${what}`, () => {
      const got = [OLD, NEW].map((on) => {
        const r = tryAction(action, { ...base, ...facts }, on);
        return LETTER[r.verdict] + (r.verdict === "Needs officer decision" ? r.questions.join() : "");
      });
      assert.deepEqual(got, [old, now]);
    });
  }
}

/* ── accept money: 2020 Regulations 23(2), 24(1)(b), 20(ii); 2026 Regulations 16(3), (4), (6), 13(e), 9(2)(d), 29(2)(f), 33 ── */
table("accept", { service: "discretionary", payment: "first", accredited: "no", amount: 60 * L }, [
  ["enough", {}, "N", "N"],
  ["below the minimum", { amount: 40 * L }, "B", "B"],
  ["one rupee short", { amount: 50 * L - 1 }, "B", "B"],
  ["exactly the minimum", { amount: 50 * L }, "N", "N"],
  ["non-discretionary is not exempt", { service: "non-discretionary", amount: 40 * L }, "B", "B"],
  ["advice is not exempt", { service: "advice", amount: 40 * L }, "B", "B"],
  ["accredited investor, disclosed and agreed", { accredited: "yes", "accredited-terms": "yes", amount: 5 * L }, "N", "N"],
  ["accredited investor, not disclosed", { accredited: "yes", "accredited-terms": "no", amount: 5 * L }, "B", "B"],
  ["co-investment", { service: "co-investment", amount: 5 * L }, "N", "N"],
  ["offshore fund", { service: "offshore", amount: 5 * L }, "N", "N"],
  ["PRIM has a lower minimum, but only once it exists", { service: "prim", amount: 30 * L }, "B", "N"],
  ["PRIM, below its own minimum", { service: "prim", amount: 24 * L }, "B", "B"],
  ["PRIM, accredited: 16(4) lifts only 16(3)", { service: "prim", accredited: "yes", "accredited-terms": "yes", amount: 10 * L }, "N", "B"],
  ["renewal below the minimum", { payment: "renewal", amount: 49 * L }, "B", "B"],
  ["renewal of a co-investment", { service: "co-investment", payment: "renewal", amount: 9 * L }, "N", "N"],
  ["small later payment", { payment: "top-up", amount: 10 * L }, "O38", "O38"],
  ["large later payment", { payment: "top-up", amount: 50 * L }, "N", "N"],
  ["small account from another firm", { payment: "transfer", amount: 45 * L }, "O41", "O41"],
]);

/* ── pay out: only guidance (FAQ 2024, questions 15 and 16) ── */
table("payout", { service: "discretionary", accredited: "no", closing: "no", value: 80 * L, "take-out": 20 * L }, [
  ["enough stays", {}, "N", "N"],
  ["exactly the minimum stays", { "take-out": 30 * L }, "N", "N"],
  ["too little stays", { "take-out": 40 * L }, "O37", "O37"],
  ["the market already took it below", { value: 40 * L, "take-out": 5 * L }, "O37", "O37"],
  ["the whole account is closed", { closing: "yes", value: "", "take-out": "" }, "N", "N"],
  ["accredited investor", { accredited: "yes", "accredited-terms": "yes", "take-out": 70 * L }, "N", "N"],
  ["co-investment", { service: "co-investment", "take-out": 70 * L }, "N", "N"],
  ["PRIM keeps its own minimum", { service: "prim", value: 40 * L, "take-out": 10 * L }, "O37", "N"],
  ["PRIM, too little stays", { service: "prim", value: 40 * L, "take-out": 20 * L }, "O37", "O37"],
  ["more than there is", { "take-out": 90 * L }, "C", "C"],
]);

/* ── start managing: 2020 Regulations 22(1), 22(3), 20(i); 2026 Regulations 15(1), 15(2)(a), 9(2) ── */
table("start", { service: "discretionary", "agreement-signed": "yes", "document-given": "yes", "contents-complete": "yes", "large-accredited": "no" }, [
  ["everything in place", {}, "N", "N"],
  ["not signed", { "agreement-signed": "no" }, "B", "B"],
  ["no Disclosure Document", { "document-given": "no" }, "B", "B"],
  ["something is missing in the agreement", { "contents-complete": "no" }, "B", "B"],
  ["only points of the Schedule are missing", { "contents-complete": "schedule-missing" }, "B", "B"],
  ["large value accredited investor, points of the Schedule missing", { "contents-complete": "schedule-missing", "large-accredited": "yes" }, "N", "N"],
  ["large value accredited investor, points of regulation 22(2) missing", { "contents-complete": "no", "large-accredited": "yes" }, "B", "N"],
  ["large value accredited investor, not signed", { "agreement-signed": "no", "large-accredited": "yes" }, "B", "B"],
  ["co-investment is not exempt", { service: "co-investment", "agreement-signed": "no" }, "B", "B"],
  ["advice is not exempt", { service: "advice", "agreement-signed": "no" }, "B", "B"],
  ["PRIM is not exempt", { service: "prim", "agreement-signed": "no" }, "B", "B"],
  ["offshore fund", { service: "offshore", "agreement-signed": "no", "document-given": "no", "contents-complete": "no" }, "N", "N"],
]);

/* ── charge a fee: 2020 Regulations 22(11); 2026 Regulations 15(3)(b), 9(2)(c); Master Circular 6.1.3.1, 6.1.3.5 ── */
table("fee", { service: "discretionary", "fee-when": "after-service" }, [
  ["afterwards", {}, "N", "N"],
  ["joining fee", { "fee-when": "before-service" }, "B", "B"],
  ["at the start of a quarter", { "fee-when": "start-of-period" }, "O39", "O39"],
  ["advice is not exempt", { service: "advice", "fee-when": "before-service" }, "B", "B"],
  ["PRIM is not exempt", { service: "prim", "fee-when": "before-service" }, "B", "B"],
  ["co-investment: the ban in the Regulations stays", { service: "co-investment", "fee-when": "before-service" }, "B", "B"],
  ["offshore fund", { service: "offshore", "fee-when": "before-service" }, "B", "N"],
]);

/* ── buy: Master Circular 3.4 to 3.7; 2020 Regulations 22(1A), 24(3A) to (3C); 2026 Regulations 15(1)(c), 17(1)(h), (i), 9(2)(e), 32 ── */
const buy: CaseFacts = {
  service: "discretionary", related: "yes", security: "shares", consent: "given", "special-client": "no", assets: 100 * L,
  "held-company": 0, "held-group": 0, "held-all": 0, buying: 10 * L, "own-limit": "no",
};
table("buy", buy, [
  ["within every limit, with consent", {}, "N", "N"],
  ["not asked", { consent: "not-asked" }, "B", "B"],
  ["refused", { consent: "refused" }, "B", "B"],
  ["exactly 15% in one company", { buying: 15 * L }, "N", "N"],
  ["one rupee more", { buying: 15 * L + 1 }, "B", "B"],
  ["exactly 25% across several", { "held-group": 15 * L, "held-all": 15 * L }, "N", "N"],
  ["26% across several", { "held-group": 15 * L, "held-all": 15 * L, buying: 11 * L }, "B", "B"],
  ["exactly 30% in all", { "held-group": 5 * L, "held-all": 20 * L }, "N", "N"],
  ["31% in all", { "held-group": 5 * L, "held-all": 20 * L, buying: 11 * L }, "B", "B"],
  ["over the client's own limit", { "own-limit": "yes", "own-limit-percent": 8 }, "B", "B"],
  ["at the client's own limit", { "own-limit": "yes", "own-limit-percent": 10 }, "N", "N"],
  ["unrated debt", { security: "debt", rated: "no" }, "B", "B"],
  ["rated debt", { security: "debt", rated: "yes" }, "N", "N"],
  ["advice", { service: "advice", consent: "not-asked", buying: 40 * L }, "N", "N"],
  ["co-investment", { service: "co-investment", consent: "not-asked", buying: 40 * L }, "N", "N"],
  ["government mandate", { "special-client": "yes", consent: "not-asked", buying: 40 * L }, "N", "N"],
  ["own mutual fund, with consent", { security: "fund" }, "N", "N"],
  ["own mutual fund, no consent", { security: "fund", consent: "not-asked" }, "O42", "O42"],
  ["offshore fund still needs consent", { service: "offshore", consent: "not-asked" }, "B", "B"],
  ["offshore fund, over the limits", { service: "offshore", buying: 40 * L }, "B", "N"],
  ["not in your group", { related: "no" }, "N", "N"],
  ["PRIM may not buy shares", { service: "prim", related: "no" }, "N", "B"],
  ["PRIM buys funds", { service: "prim", related: "no", security: "fund" }, "N", "N"],
  ["holdings that cannot be right", { "held-company": 20 * L, "held-group": 5 * L, "held-all": 5 * L, buying: 1 * L, assets: 1000 * L }, "C", "C"],
]);

/* ── missing information ── */

const COMPLETE: Record<ActionId, CaseFacts> = {
  accept: { service: "discretionary", payment: "first", accredited: "yes", "accredited-terms": "yes", amount: 60 * L },
  payout: { service: "discretionary", accredited: "yes", "accredited-terms": "yes", closing: "no", value: 80 * L, "take-out": 20 * L },
  start: { service: "discretionary", "agreement-signed": "yes", "document-given": "yes", "contents-complete": "yes", "large-accredited": "no" },
  fee: { service: "discretionary", "fee-when": "after-service" },
  buy: { ...buy, security: "debt", rated: "yes", "own-limit": "yes", "own-limit-percent": 20 },
  "aif-accept": { "aif-commits": 150 * L },
  "aif-invest": { "aif-investable": 1000 * L, "aif-held": 0, "aif-buying": 50 * L },
  "aif-trade": { "aif-net-assets": 100 * L, "aif-exposure": 100 * L },
};

/** Every combination of the choices in one action, with sample amounts. */
function* combinations(action: ActionId): Generator<CaseFacts> {
  const choices = ACTIONS.find((a) => a.id === action)!.fields.filter((f) => FIELDS[f].kind === "choice");
  const amounts = COMPLETE[action];
  const go = function* (n: number, facts: CaseFacts): Generator<CaseFacts> {
    if (n === choices.length) return yield facts;
    for (const o of FIELDS[choices[n]].options!) yield* go(n + 1, { ...facts, [choices[n]]: o.value });
  };
  yield* go(0, { "own-limit-percent": 20, rated: "yes", ...amounts });
}

for (const action of Object.keys(COMPLETE) as ActionId[]) {
  test(`${action}: a blank answer never gives "No breach", in any combination`, () => {
    let tried = 0;
    let clean = 0;
    for (const on of [OLD, NEW]) {
      for (const facts of combinations(action)) {
        if (tryAction(action, facts, on).verdict !== "No breach found in these checks") continue;
        clean++;
        for (const f of fieldsToAsk(action, facts)) {
          const r = tryAction(action, { ...facts, [f]: "" }, on);
          tried++;
          assert.notEqual(r.verdict, "No breach found in these checks", `${f} blank in ${JSON.stringify(facts)}`);
          if (r.verdict === "Cannot decide (information missing)") assert.ok(r.missing.includes(FIELDS[f].label), `${f} is not named`);
        }
      }
    }
    assert.ok(clean > 1 && tried >= 4, `${clean} ${tried}`);
  });
}

test("no date, or no real date, means no answer", () => {
  for (const on of ["", "2027-02-30", "soon"]) {
    const r = tryAction("fee", COMPLETE.fee, on);
    assert.equal(r.verdict, "Cannot decide (information missing)");
    assert.deepEqual(r.missing, ["Date of the action"]);
  }
  assert.equal(tryAction("fee", {}, "").missing.length, 3);
});

test("a breach is shown even when something else is missing", () => {
  const r = tryAction("start", { service: "discretionary", "agreement-signed": "no" }, OLD);
  assert.equal(r.verdict, "Breach");
  assert.ok(r.missing.length >= 2);
});

/* ── what the officer sees ── */

test("the four results use the agreed words", () => {
  assert.deepEqual(VERDICTS.map((v) => STOP_WORD[v]), ["Stop", "Cannot decide (information missing)", "Needs officer decision", "No breach found in these checks"]);
});

test("Log is the default and lets everything go on; Warn asks; Block refuses", () => {
  assert.deepEqual(MODES.map((m) => m.id), ["log", "warn", "block"]);
  const goes = (mode: (typeof MODES)[number]["id"]) => VERDICTS.map((v) => outcome(mode, v).goesOn);
  assert.deepEqual(goes("log"), ["yes", "yes", "yes", "yes"]);
  assert.deepEqual(goes("warn"), ["ask", "ask", "ask", "yes"]);
  assert.deepEqual(goes("block"), ["no", "no", "no", "yes"]);
  assert.match(outcome("block", "Cannot decide (information missing)").text, /missing/i);
  assert.match(outcome("block", "Needs officer decision").text, /officer/i);
});

test("each result has the rule, its source and the numbers used", () => {
  const r = tryAction("buy", { ...buy, buying: 16 * L }, OLD);
  const hit = r.results.filter((x) => x.verdict === "Breach");
  assert.deepEqual(hit.map((x) => x.rule.id), ["limit-company"]);
  assert.deepEqual(hit[0].numbers.map((n) => n.text), ["Rs 16 lakh", "Rs 15 lakh"]);
  assert.ok(hit[0].sources.some((s) => s.doc === "MC-2025" && s.paragraph.startsWith("3.4.2")));
  assert.ok(hit[0].rule.fix.length > 10);
});

test("rules that are about something else are named, so an empty list is never a surprise", () => {
  const r = tryAction("buy", { ...buy, related: "no" }, OLD);
  assert.equal(r.results.length, 0);
  assert.ok(r.leftOut.length >= 5);
});

test("every action asks exactly what its rules need, and says what it does not check", () => {
  for (const a of ACTIONS) {
    const needed = new Set(LAB_RULES.filter((r) => a.subjects.includes(r.subject)).flatMap(fieldsIn));
    for (const f of [...needed]) (FIELDS[f].ask ? fieldsIn({ broken: FIELDS[f].ask, exceptions: [], unclear: [] } as never) : []).forEach((x) => needed.add(x));
    assert.deepEqual([...a.fields].sort(), [...needed].sort(), a.id);
    assert.ok(a.notChecked.length > 20, a.id);
  }
  for (const a of RAW_ACTIONS) for (const t of [a.title, a.notChecked, ...a.mustFit.map((m) => m.otherwise)]) assert.deepEqual(typedIn(t.replace(/\{[^}]*\}/g, "")), []);
});

test("rules from the circular carry a warning once the new Regulations start", () => {
  assert.equal(tryAction("buy", buy, OLD).mayChange, false);
  assert.equal(tryAction("buy", buy, NEW).mayChange, true);
});

/* ── typed amounts ── */

test("a typed amount is read exactly, or counts as missing", () => {
  const money = (s: string) => readTyped("amount", s);
  assert.equal(money("4000000"), 40 * L);
  assert.equal(money(" 40,00,000 "), 40 * L);
  assert.equal(money("4999999.5"), 4999999.5);
  for (const bad of ["", "  ", "40 lakh", "Rs 4000000", "-4000000", "4e6", "0x10", "40.00.000", ",", "Infinity", "1.", "1,2,3", "40,00"]) assert.equal(money(bad), "", bad);
  assert.equal(readTyped("own-limit-percent", "10"), 10);
  assert.equal(readTyped("own-limit-percent", "101"), "");
  assert.equal(readTyped("service", "advice"), "advice");
});

test("an unreadable amount never gives No breach, and is named", () => {
  const r = tryAction("accept", { ...COMPLETE.accept, amount: readTyped("amount", "60 lakh") }, OLD);
  assert.equal(r.verdict, "Cannot decide (information missing)");
  assert.deepEqual(r.missing, [FIELDS.amount.label]);
});

/* ── sample actions on the page ── */

test("the sample actions give the results worked out by hand", () => {
  const got = EXAMPLES.map((e) => [e.id, ...[OLD, NEW].map((on) => LETTER[tryAction(e.action, e.answers, on).verdict])]);
  assert.deepEqual(got, [
    ["small-client", "B", "B"],
    ["no-agreement", "B", "B"],
    ["joining-fee", "B", "B"],
    ["no-consent", "B", "B"],
    ["offshore-fee", "B", "N"],
    ["consent-blank", "C", "C"],
    ["part-payout", "O", "O"],
    ["large-client", "N", "N"],
    ["aif-small", "B", "B"],
    ["aif-small-accredited", "N", "N"],
    ["aif-one-company", "B", "B"],
    ["aif-no-vote", "B", "B"],
    ["aif-too-much-leverage", "B", "B"],
  ]);
  for (const e of EXAMPLES) assert.deepEqual(typedIn(e.title), [], e.id);
});

test("a date outside the range we hold rules for gives no answer", () => {
  for (const on of [EARLIEST_DATE, LATEST_DATE]) assert.equal(tryAction("fee", COMPLETE.fee, on).verdict, "No breach found in these checks", on);
  for (const on of ["2015-06-01", addCalendarDays(EARLIEST_DATE, -1), addCalendarDays(LATEST_DATE, 1)]) {
    const r = tryAction("fee", COMPLETE.fee, on);
    assert.equal(r.verdict, "Cannot decide (information missing)", on);
    assert.equal(r.results.length, 0);
    assert.match(r.problems.join(), /only for dates from/);
  }
});

test("an old answer to a question that is no longer shown does not count", () => {
  const r = tryAction("buy", { ...buy, security: "fund", "held-company": 20 * L, "held-group": 5 * L }, OLD);
  assert.deepEqual([r.verdict, r.problems], ["No breach found in these checks", []]);
});

test("with no rules there is no answer, never No breach", () => {
  assert.equal(tryAction("fee", COMPLETE.fee, OLD, { rules: [] }).verdict, "Cannot decide (information missing)");
});

test("a payment of nothing counts as missing", () => {
  assert.equal(readTyped("amount", "0"), "");
  const r = tryAction("accept", { ...COMPLETE.accept, amount: 0 }, OLD);
  assert.deepEqual([r.verdict, r.missing], ["Cannot decide (information missing)", [FIELDS.amount.label]]);
});
