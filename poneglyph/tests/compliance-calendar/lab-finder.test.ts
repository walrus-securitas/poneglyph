/* Loophole finder. Expected answers were worked out by hand from the sources,
   before the code. Amounts are in rupees; L is one lakh. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { OPEN_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import { conflicts, dateGaps, explore, findAll, findForAif, forPage, limitsOf, unclearWords, type Found, notCovered } from "@/lib/rule-lab/finder";
import { LAB_RULES } from "@/lib/rule-lab/rules";
import { RAW_SEARCH_TEXTS, SEARCHES } from "@/lib/rule-lab/searches";
import type { LabRule } from "@/lib/rule-lab/types";
import { typedIn } from "./scan";

const OLD = "2027-03-31";
const NEW = "2027-04-01";
const search = (id: string) => SEARCHES.find((s) => s.id === id)!;
const groups = (f: Found) => f.findings.map((g) => [g.steps.join("+"), g.questions.join(), g.count, g.example.map((s) => s.text).join(" | ")]);
const only = (f: Found) => f.findings.map((g) => [g.steps.join("+"), g.questions.join()]);
const without = (id: string) => LAB_RULES.filter((r) => r.id !== id);
const change = (id: string, to: Partial<LabRule>) => LAB_RULES.map((r) => (r.id === id ? { ...r, ...to } : r));

/* ── the minimum, two steps, an ordinary client, 2020 Regulations.
   First step: 4 first payments (one refused: Rs 25 lakh) and 4 accounts from
   another firm (one of Rs 25 lakh defeats the purpose at once, question 41).
   That leaves 3 + 3 accounts, of Rs 50, 75 and 100 lakh. Second step: 4 later
   payments, a fall and a rise for each (6 x 6 = 36), and 1, 2 or 3 payouts
   (2 x 6 = 12), of which 1 per account leaves too little. ── */
test("the minimum, two steps: every sequence is tried and counted", () => {
  const f = explore(search("minimum"), OLD, { maxSteps: 2, starts: ["ordinary"] });
  assert.equal(f.tried, 8 + 36 + 12);
  assert.deepEqual(f.closed.map((c) => [c.rule.id, c.count]), [["minimum-2020", 1]]);
  assert.deepEqual(groups(f), [
    ["transfer", "41", 1, "An account of Rs 25 lakh moves in from another firm"],
    ["payout", "37", 6, "A new client pays Rs 50 lakh | The client takes out Rs 25 lakh"],
  ]);
});

test("the minimum, full search: three ways, each held up only by an open question", () => {
  for (const on of [OLD, NEW]) {
    const f = explore(search("minimum"), on);
    assert.deepEqual(only(f).sort(), [["accreditation-ends", "40"], ["payout", "37"], ["transfer", "41"]], on);
    assert.ok(f.findings.every((g) => g.example.length <= 2), "the smallest example is shown");
    assert.ok(f.tried > 1000);
  }
});

test("a market fall alone is not a finding", () => {
  const f = explore(search("minimum"), OLD, { maxSteps: 4 });
  for (const g of f.findings) assert.ok(g.steps.some((s) => ["transfer", "payout", "accreditation-ends"].includes(s)));
});

test("an account that met the minimum when its exemption ended is not a finding, even if it falls later", () => {
  const f = explore(search("minimum"), OLD, { starts: ["accredited"] });
  assert.ok(f.findings.every((g) => g.questions.length), JSON.stringify(only(f)));
});

test("PRIM is tried only once it exists", () => {
  assert.deepEqual(explore(search("minimum"), OLD, { starts: ["prim"] }).tried, 0);
  const f = explore(search("minimum"), NEW, { starts: ["prim"], maxSteps: 2 });
  assert.equal(f.tried, 56);
  assert.deepEqual(groups(f)[1], ["payout", "37", 6, "A new client pays Rs 25 lakh | The client takes out Rs 12.5 lakh"]);
});

/* ── the firm's own group ──
   Assets are four times the minimum: Rs 200 lakh. The limits are Rs 30, 50 and
   60 lakh. Buying Rs 80 lakh of the group's mutual fund passes at once. Shares
   of 40 lakh pass, and after the client takes half they are 40% of the rest:
   3.5.7 closes that, unless the client waived it. The 2026 Regulations no longer
   say "at the time of making investments", so there the waiver is question 44. */
test("own group: mutual funds and a signed waiver", () => {
  for (const [on, waived] of [[OLD, ""], [NEW, "44"]] as const) {
    const f = explore(search("own-group"), on, { maxSteps: 3 });
    assert.deepEqual(only(f), [["fund", ""], ["half-out", waived]], on);
    assert.deepEqual(f.findings[0].example.map((s) => s.text), ["You buy units of your group's mutual fund for Rs 80 lakh"]);
    assert.equal(f.findings[1].example.length, 3);
    assert.equal(f.findings[1].start, "waiver");
    assert.ok(f.closed.some((c) => c.rule.id === (on === OLD ? "passive-limit-2020" : "passive-limit-2026") && c.count > 0));
    assert.ok(f.closed.some((c) => c.rule.id === "limit-company"));
  }
});

test("own group, no waiver: only the mutual fund is left", () => {
  assert.deepEqual(only(explore(search("own-group"), OLD, { maxSteps: 4, starts: ["no-waiver"] })), [["fund", ""]]);
});

/* ── fees and the exit charge ──
   The client joins with Rs 200 lakh, and one unit is Rs 50 lakh. A loss of 50, a
   renewal, a gain of 50: the value is back at 200, but the fee is charged on 50.
   After three years there is no exit charge. After a renewal the first-year
   charge of 3% on 50 lakh is Rs 1.5 lakh. Whether a renewal starts either count
   again is question 49. */
test("fees: a renewal may start the high water mark and the exit charge again", () => {
  for (const on of [OLD, NEW]) {
    const f = explore(search("fees"), on);
    assert.deepEqual(f.findings.map((g) => [g.steps.join("+"), g.questions.join(), g.example.map((s) => s.text).join(" | "), g.end]), [
      ["renew+exit", "49", "The agreement ends and is renewed | The client takes out Rs 50 lakh and you charge the exit load", "Exit charge although the client joined 3 years ago or more: Rs 1.5 lakh."],
      ["renew+fee", "49", "A year passes and the account loses Rs 50 lakh | The agreement ends and is renewed | A year passes and the account gains Rs 50 lakh | You charge a performance fee", "Gain in the fee that only makes up an earlier loss: Rs 50 lakh."],
    ], on);
  }
});

/* First step of a new client: 2 gains, 2 losses, a fee on added money (refused)
   and an exit charge in the first year. The client of three years can also renew,
   and there the exit charge is refused. In three steps: a loss (2), a gain (2),
   and a fee on that whole gain although the account is below its old high. */
test("fees, one step: what each rule stops", () => {
  const closed = (start: string) => { const f = explore(search("fees"), OLD, { maxSteps: 1, starts: [start] }); return [f.tried, f.findings.length, f.closed.map((c) => `${c.rule.id} ${c.count}`).sort()]; };
  assert.deepEqual(closed("new"), [6, 0, ["performance-added-money 1"]]);
  const marks = (amounts = {}) => explore(search("fees"), OLD, { maxSteps: 3, starts: ["new"], amounts }).closed.find((c) => c.rule.id === "performance-mark")!.count;
  assert.equal(marks({ "fee-on-deposit": [] }), 2 * 2);
  /* a fee on added money also breaks the mark rule while the account is below its high: after a loss (2), and
     after loss-gain (1), loss-loss (3), gain-loss (1), loss-payout (2) and payout-loss (2) */
  assert.equal(marks(), 4 + 2 + 1 + 3 + 1 + 2 + 2);
  assert.deepEqual(closed("old"), [7, 0, ["exit-load-limits 1", "performance-added-money 1"]]);
});

test("fees: if a renewal surely started a new count, nothing would stand in the way", () => {
  const f = explore(search("fees"), OLD, { rules: LAB_RULES.map((r) => ({ ...r, unclear: r.unclear?.filter((u) => u.question !== 49) })) });
  assert.deepEqual(only(f), [["renew+exit", ""], ["renew+fee", ""]]);
});

/* ── what the firm's group earns ──
   The year's broking charges are 0.5% of Rs 200 lakh: Rs 1 lakh. One associate
   may get 20%: Rs 20,000. Three of them get 60%, in any order (3! = 6). SEBI's
   answer 17 says each associate has its own limit. */
test("own earnings: three associate brokers, and two fees on the same money", () => {
  for (const on of [OLD, NEW]) {
    const f = explore(search("own-earnings"), on);
    assert.deepEqual(only(f), [["own-fee", "50"], ["broker-a+broker-b+broker-c", ""]], on);
    assert.equal(f.findings[1].count, 6);
    assert.equal(f.findings[1].end, "Broking charges of the year that went to your own group: Rs 60,000 of Rs 1 lakh, or 60%.");
    assert.ok(f.findings[1].intended.length && !f.findings[0].intended.length);
  }
  const one = explore(search("own-earnings"), OLD, { maxSteps: 1 });
  assert.deepEqual([one.tried, one.closed.map((c) => `${c.rule.id} ${c.count}`).sort()], [11, ["associate-charges 3", "associate-rate 1"]]);
  assert.deepEqual(only(explore(search("own-earnings"), OLD, { maxSteps: 2 })), [["own-fee", "50"]]);
});

/* ── client money ──
   Until 31 March 2027 the firm's own money may never sit with client money. The
   2026 Regulations lift that for liquid funds, the circular does not: question
   51. "Short term" has no number of days: question 52. */
test("client money: the firm's money in the same fund, and money that waits", () => {
  const old = explore(search("client-money"), OLD);
  assert.deepEqual(groups(old).map((g) => g.slice(0, 3)), [["quarter", "52", 1]]);
  assert.deepEqual([old.tried, old.closed.map((c) => `${c.rule.id} ${c.count}`).sort()], [7, ["one-client-for-another 2", "own-money-apart 2", "waiting-money 1"]]);
  const now = explore(search("client-money"), NEW);
  assert.deepEqual(groups(now).map((g) => g.slice(0, 3)), [["firm-money", "51", 1], ["quarter", "52", 1]]);
  assert.deepEqual(now.closed.map((c) => `${c.rule.id} ${c.count}`).sort(), ["one-client-for-another 2", "own-money-apart 1"]);
});

/* ── consent ──
   A client who said no: 2 purchases of shares (refused), 2 of the group's fund
   (question 42), 2 through advice, 1 company that joins the group, 1 loan of
   shares on a general line, and 3 things that need a real yes (refused). */
test("consent: a No can still end in the group, and a Yes has no way back", () => {
  for (const on of [OLD, NEW]) {
    const f = explore(search("consent"), on);
    assert.deepEqual(only(f), [["fund", "42"], ["advise", ""], ["joins", ""], ["lend", ""], ["takes-back", ""]], on);
    assert.equal(f.findings[4].start, "yes");
    const one = explore(search("consent"), on, { maxSteps: 1, starts: ["no"] });
    assert.deepEqual([one.tried, one.closed.map((c) => `${c.rule.id} ${c.count}`).sort()], [11, ["consent-first 2", "lending-permission 1", "new-terms 1", "off-market-permission 1"]]);
    assert.deepEqual(one.findings.map((g) => g.count), [2, 2, 1, 1]);
  }
});

test("own group: the finder says what a mutual fund itself may hold in its group", () => {
  const s = JSON.stringify(search("own-group").related);
  assert.match(s, /up to 25% of its value/);
  assert.match(s, /"doc":"MF-MC-2026"/);
  assert.doesNotMatch(search("own-group").notTried, /were not read/);
});

/* ── findings come from the rules, not from a list ── */

test("make the guidance on payouts a rule, and that finding is gone and counted as closed", () => {
  const f = explore(search("minimum"), OLD, { maxSteps: 2, starts: ["ordinary"], rules: change("payout-leaves-minimum", { strength: "rule" }) });
  assert.deepEqual(only(f), [["transfer", "41"]]);
  assert.deepEqual(f.closed.map((c) => [c.rule.id, c.count]).sort(), [["minimum-2020", 1], ["payout-leaves-minimum", 6]]);
});

test("take the guidance away, and nothing stops the payout", () => {
  const f = explore(search("minimum"), OLD, { maxSteps: 2, starts: ["ordinary"], rules: without("payout-leaves-minimum") });
  assert.deepEqual(only(f), [["transfer", "41"], ["payout", ""]]);
});

test("take the minimum itself away, and a small first payment is found", () => {
  const f = explore(search("minimum"), OLD, { maxSteps: 1, starts: ["ordinary"], rules: without("minimum-2020") });
  assert.deepEqual(only(f), [["join", ""], ["transfer", ""]]);
});

test("take the waiver away, and only the mutual fund is left", () => {
  const f = explore(search("own-group"), OLD, { maxSteps: 3, rules: change("passive-limit-2020", { exceptions: [] }) });
  assert.deepEqual(only(f), [["fund", ""]]);
});

test("if nothing is found, the list is empty", () => {
  assert.deepEqual(explore(search("own-group"), OLD, { maxSteps: 1, starts: ["no-waiver"], amounts: { fund: [1] } }).findings, []);
});

/* ── dates that no rule covers ── */

test("old investments over the limit: bought from 16 January 2020 to 19 September 2022, nothing says what applies", () => {
  assert.deepEqual(dateGaps().map((g) => [g.from, g.to, g.question]), [["2020-01-16", "2022-09-19", 13]]);
  assert.deepEqual(dateGaps(LAB_RULES.filter((r) => r.subject !== "held-limits")), []);
});

test("a purchase the old rules already forbade is a breach, not a gap", () => {
  assert.deepEqual(dateGaps(change("held-limits-2020", { exceptions: [] })), []);
});

/* ── rules that disagree ── */

test("conflicts: client money in a liquid fund, and every duty with two readings", () => {
  const c = conflicts();
  assert.deepEqual(c.between.map((x) => [x.question, x.rules.map((r) => r.id).sort()]), [[51, ["own-money-apart", "waiting-money"]]]);
  assert.match(c.between[0].when, /liquid mutual fund.*own money/i);
  /* every pair of rules that the data calls a disagreement is on the page */
  const pairs = LAB_RULES.flatMap((r) => (r.exceptions ?? []).flatMap((e) => (e.against ? [e.question!] : [])));
  assert.deepEqual(c.between.map((x) => x.question).sort(), pairs.sort());
  assert.deepEqual(c.readings.map((x) => x.item.id).sort(), ALL_ITEMS.filter((i) => i.otherReading).map((i) => i.id).sort());
  assert.equal(c.readings.length, 4);
  for (const r of c.readings) assert.notEqual(r.first, r.second, r.item.id);
  const gone = change("own-money-apart", { exceptions: [] });
  assert.deepEqual(conflicts(gone).between, []);
});

/* ── unclear words ── */

test("every open question is shown once: in a finding, a conflict or the list", () => {
  const all = findAll();
  const above = new Set([...all.searches.flatMap((s) => s.findings.flatMap((g) => g.questions)), ...all.gaps.map((g) => g.question), ...all.conflicts.between.map((c) => c.question), ...all.conflicts.readings.flatMap((r) => r.item.openQuestions ?? [])]);
  assert.deepEqual(all.unclear.map((q) => q.number), unclearWords(above).map((q) => q.number));
  const listed = [...all.unclear, ...findForAif().unclear].map((q) => q.number);
  assert.deepEqual([...above, ...listed].sort((a, b) => a - b), OPEN_QUESTIONS.map((q) => q.number).sort((a, b) => a - b));
  assert.deepEqual([...above].sort((a, b) => a - b), [6, 13, 24, 26, 37, 40, 41, 42, 44, 49, 50, 51, 52]);
  assert.ok(all.unclear.every((q) => q.choice.length > 3 && q.sources.length));
});

/* ── what is shown ── */

test("findings on both dates are shown once, with the dates they hold for", () => {
  const all = findAll();
  assert.deepEqual(all.searches.map((s) => s.search.id), ["minimum", "own-group", "consent", "client-money", "fees", "own-earnings"]);
  for (const s of all.searches) {
    assert.deepEqual(new Set(s.findings.map((g) => g.steps.join() + g.questions.join())).size, s.findings.length);
    assert.ok(s.tried > 0 && s.closed.length > 0);
  }
  assert.deepEqual(all.searches.flatMap((s) => s.findings.map((g) => [g.steps.join(), g.questions.join(), g.rulesOf.join()])), [
    ["transfer", "41", "old,new"], ["payout", "37", "old,new"], ["accreditation-ends", "40", "old,new"],
    ["fund", "", "old,new"], ["half-out", "", "old"], ["half-out", "44", "new"],
    ["fund", "42", "old,new"], ["advise", "", "old,new"], ["joins", "", "old,new"], ["lend", "", "old,new"], ["takes-back", "", "old,new"],
    ["quarter", "52", "old,new"], ["firm-money", "51", "new"],
    ["renew,exit", "49", "old,new"], ["renew,fee", "49", "old,new"],
    ["own-fee", "50", "old,new"], ["broker-a,broker-b,broker-c", "", "old,new"],
  ]);
});

test("every finding has a source with a quote and a control", () => {
  for (const s of findAll().searches) for (const g of s.findings) {
    assert.ok(g.controls.length, g.steps.join());
    assert.ok(g.title.length > 10 && !/[{}]/.test(g.title), g.title);
    assert.ok(g.sources.length && g.sources.every((x) => x.quote && x.paragraph), g.steps.join());
  }
});

test("each search says its purpose, its limits and what it leaves out, with no number typed in", () => {
  for (const s of SEARCHES) {
    assert.ok(s.purpose.length > 30 && limitsOf(s).length >= 3 && s.notTried.length > 20 && s.related.length, s.id);
    assert.doesNotMatch([s.purpose, s.notTried, ...limitsOf(s)].join(), /\{/);
  }
  for (const t of RAW_SEARCH_TEXTS) assert.deepEqual(typedIn(t.replace(/\{[^}]*\}/g, "")), [], t);
});

test("each step shows its own amounts", () => {
  const own = limitsOf(search("own-group")).join("\n");
  assert.match(own, /shares of group company A \(1, 2, 3 units\)/);
  assert.match(own, /mutual fund \(2, 4, 8 units\)/);
  assert.match(own, /One unit is a third of the limit for one company/);
});

test("the page gets plain data only", () => {
  const p = forPage();
  assert.deepEqual(JSON.parse(JSON.stringify(p)), p);
  assert.equal(p.searches.length, SEARCHES.length);
  assert.ok(p.searches[0].limits.length === 4 && p.searches[0].purpose.length > 30);
});

test("the page says which rules the search does not cover", () => {
  assert.deepEqual(notCovered([]).approved, []);
  const searched = findAll().searches[0].closed[0].rule;
  const other = notCovered([]).rules[0];
  const rule = (r: LabRule) => ({ title: "T", before: null, startsOn: "2027-01-15", updated: [r], stopped: [] });
  assert.deepEqual(notCovered([rule(searched), rule(other)]).approved.map((a) => a.old), [[searched.name], []]);
  /* a rule that stopped a sequence was searched, so it is never in this list */
  const names = new Set(notCovered([]).rules.map((r) => r.id));
  for (const s of findAll().searches) for (const c of s.closed) assert.ok(!names.has(c.rule.id), c.rule.id);
  assert.ok(notCovered([]).rules.length < LAB_RULES.length);
});

test("the same search always gives the same result, quickly", () => {
  /* computing time, not time on the clock: other programs must not make this fail */
  const start = process.cpuUsage();
  assert.deepEqual(JSON.stringify(findAll()), JSON.stringify(findAll()));
  const used = process.cpuUsage(start).user / 1000;
  assert.ok(used < 4000, `${used} ms`);
});
