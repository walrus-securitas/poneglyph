/* The errors found when every duty was checked again on 24 December 2026.
   Expected answers are worked out by hand
   from the sources, not from the calendar. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { deadlineAfter } from "@/lib/compliance-calendar/engine";
import { ALL_ITEMS, TOPICS } from "@/lib/compliance-calendar/items";
import { OPEN_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import { expand, REGISTER } from "@/lib/compliance-calendar/paragraphs";
import type { SourceId } from "@/lib/compliance-calendar/sources";
import { buildView, inForceText } from "@/lib/compliance-calendar/view";

const TODAY = "2026-12-24";
const item = (id: string) => {
  const found = ALL_ITEMS.find((i) => i.id === id);
  assert.ok(found, `no item ${id}`);
  return found;
};
const itemsFor = (doc: SourceId, para: string) => REGISTER.find((r) => r.doc === doc)!.marks.find((m) => expand(m.paras).includes(para))?.items ?? [];
const says = (id: string) => [item(id).duty, ...(item(id).notes ?? []), ...item(id).steps.map((s) => s.action)].join(" ");
const cites = (id: string, doc: SourceId, para: string) => item(id).sources.some((s) => s.doc === doc && s.paragraph.includes(para));

test("1: the written policy is needed today, by circular, and from 1 April 2027 by regulation", () => {
  const i = item("written-policies");
  assert.equal(i.startsOn, null);
  assert.equal(i.type, "Regular filing");
  assert.match(inForceText(i), /^Already in force/);
  assert.ok(cites("written-policies", "MC-2025", "2.6"));
  assert.match(says(i.id), /only give advice/i);
  assert.match(says(i.id), /1 April 2027/);
  assert.ok(i.openQuestions?.includes(14));
});

test("2 and 3: reporting a breach to SEBI is its own duty, for every firm, and the separate-person rule is not new", () => {
  const report = item("report-non-compliance");
  assert.equal(report.appliesTo.decidedBy, null);
  assert.match(report.duty, /at once/i);
  assert.ok(cites(report.id, "REG-2020", "34(2)") && cites(report.id, "REG-2026", "27(4)"));
  assert.deepEqual([itemsFor("REG-2020", "34(2)"), itemsFor("REG-2026", "27(4)")], [[report.id], [report.id]]);
  const separate = item("compliance-officer-separate");
  assert.equal(separate.type, "Regular filing");
  assert.equal(separate.change, undefined);
  assert.doesNotMatch(separate.duty, /report/i);
});

test("4: problems in the auditor's report must be fixed within 2 months of the date of that report", () => {
  const due = (day: string) => {
    const e = deadlineAfter(item("audit-findings"), day, null);
    return e.kind === "date" ? e.due : e.kind;
  };
  assert.equal(due("2026-08-31"), "2026-10-31");
  assert.equal(due("2026-12-31"), "2027-02-28");
  assert.deepEqual([itemsFor("REG-2020", "32"), itemsFor("REG-2026", "25")], [["audit-findings"], ["audit-findings"]]);
});

test("5: eligible fund managers report every quarter until 31 March 2027, then every month", () => {
  const now = item("eligible-fund-manager-quarterly");
  assert.deepEqual([now.startsOn, now.endsOn, now.replacedBy], [null, "2027-03-31", "eligible-fund-manager-reports"]);
  assert.equal(now.period.kind === "repeats" && now.period.every, "quarter");
  assert.deepEqual(itemsFor("REG-2020", "19(11)"), [now.id]);
  const answers = (a: string) => ({ "eligible-fund-manager": a }) as never;
  const shown = (day: string, a: string) => JSON.stringify(buildView(ALL_ITEMS, answers(a), day, null)).includes(`"${now.id}"`);
  assert.ok(shown(TODAY, "yes"));
  assert.ok(shown(TODAY, "not-sure"));
});

test("6: today's list of rules that do not apply to offshore funds is regulation 20", () => {
  assert.match(says("offshore-funds"), /Regulation 20 of the 2020 Regulations/);
  assert.match(says("offshore-funds"), /9\(2\)/);
});

test("7: the yearly review of the crisis plan does not bind firms that self-certify, and an officer decides how often", () => {
  const i = item("cyber-crisis-plan");
  assert.equal(i.status, "Needs officer decision");
  assert.match(says(i.id), /self-certif/i);
  assert.match(says(i.id), /after (every|an) incident/i);
  const q = OPEN_QUESTIONS.find((x) => i.openQuestions?.includes(x.number));
  assert.match(q!.question, /2 years/);
});

test("8: after an incident, an approved auditor checks whether the attacker is still inside", () => {
  assert.match(says("cyber-after-incident"), /compromise assessment/i);
  assert.ok(cites("cyber-after-incident", "CYBER-2024", "RS.AN"));
});

test("9: the AI advisory is kept, but an officer decides whether it binds", () => {
  const i = item("cyber-ai-advisory");
  assert.equal(i.label, "Required by SEBI");
  assert.equal(i.status, "Needs officer decision");
  assert.ok(OPEN_QUESTIONS.some((q) => i.openQuestions?.includes(q.number) && /advisory/i.test(q.question)));
});

test("10 to 12: exceptions for co-investment work are on the page", () => {
  assert.match(says("order-allocation"), /co-investment/i);
  assert.match(says("automated-system"), /co-investment/i);
  assert.match(says("client-leaves"), /co-investment/i);
  assert.match(says("investment-rules"), /co-investment[^.]*(100%|only)/i);
});

test("13: a bond trade between two portfolio managers' clients goes through the platform one to one", () => {
  assert.match(says("corporate-bonds-rfq"), /both sides/i);
  assert.ok(cites("corporate-bonds-rfq", "MC-2025", "3.1.1"));
});

test("14: advisory and co-investment clients can both be left out of the performance audit", () => {
  assert.match(says("performance-audit-report"), /advisory and co-investment clients/i);
});

test("15: the list of events to report to SEBI names all grounds", () => {
  assert.match(item("fit-proper-event").duty, /unsound mind/);
});

test("16: a distributor certified before 7 September 2021 is exempt until the certificate lapses", () => {
  assert.match(says("nism-distributor"), /7 September 2021/);
});

test("17: in SEBI's short procedure extra time ends at 15 calendar days", () => {
  assert.match(says("sebi-notice-reply"), /15 calendar days/);
});

test("18 and 28: up-front fees are banned for every firm, and how often a performance fee may be charged is open", () => {
  const i = item("fee-limits");
  assert.equal(i.appliesTo.decidedBy, null);
  assert.equal(i.status, "Needs officer decision");
  const linked = OPEN_QUESTIONS.filter((q) => i.openQuestions?.includes(q.number)).map((q) => q.question).join(" ");
  assert.match(linked, /performance fee/i);
  assert.match(linked, /up-front fee/i);
  assert.match(says(i.id), /co-investment/i);
});

test("19, 20 and 23: who asks for a duty is labelled as the source says", () => {
  for (const id of ["aml-other-reports", "fatca-correct-report"]) assert.equal(item(id).label, "Required by law", id);
  /* 21 was withdrawn: SEBI's KYC circular, paras 114 and 118, still asks for this one */
  assert.equal(item("kyc-ckycr").label, "Required by SEBI");
  assert.equal(item("regulations-replaced").label, "Our suggestion");
});

test("22: the standard agreement is not a duty; the warning sits with the client agreement", () => {
  assert.ok(!ALL_ITEMS.some((i) => i.id === "standard-agreement"));
  assert.match(says("client-agreement"), /standard agreement/i);
});

test("24 and 25: a permission is written as the condition it comes with", () => {
  assert.match(item("prim").duty, /SEBI's permission/);
  assert.match(item("prim").duty, /separate investment approach/i);
  assert.match(item("investment-limits").duty, /^Invest only/);
});

test("26: the insider trading code is asked for once", () => {
  assert.doesNotMatch(says("written-policies"), /insider/i);
  assert.ok(cites("insider-code", "REG-2026", "16(22)") && cites("insider-code", "REG-2020", "13(b)"));
  assert.deepEqual([itemsFor("REG-2020", "Schedule III 13(b)"), itemsFor("REG-2026", "16(22)"), itemsFor("MC-2025", "1.2.5")], Array(3).fill(["insider-code"]));
});

test("27: every row of the cyber framework's Table 15 is in the register", () => {
  assert.deepEqual(itemsFor("CYBER-2024", "Table 15 row 16"), ["cyber-crisis-plan"]);
});

test("29: firms that self-certify are not told that they need no cyber audit, while that is an open question", () => {
  assert.doesNotMatch(item("cyber-self-certificate").duty, /no cyber audit is needed/i);
  assert.ok(item("cyber-self-certificate").openQuestions?.includes(31));
});

test("no duty is a plain permission", () => {
  for (const i of ALL_ITEMS) assert.doesNotMatch(i.duty, /^(You may|An existing PMS may|The Regulations allow)/, i.id);
});

test("every duty sits in exactly one topic", () => {
  const ids = TOPICS.flatMap((t) => t.items.map((i) => i.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, ALL_ITEMS.length);
});
