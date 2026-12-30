import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidDate } from "@/lib/compliance-calendar/dates";
import { MAIN_BUSINESS } from "@/lib/compliance-calendar/settings";
import { FIRM_QUESTIONS } from "@/lib/compliance-calendar/firm-questions";
import { ALL_ITEMS as items } from "@/lib/compliance-calendar/items";
import { ANSWERED_QUESTIONS, OPEN_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import { SOURCES } from "@/lib/compliance-calendar/sources";

test("item ids are unique", () => {
  assert.equal(new Set(items.map((i) => i.id)).size, items.length);
});

test("every item names a source we list, with a paragraph", () => {
  for (const i of items) {
    assert.ok(i.sources.length > 0, i.id);
    for (const s of i.sources) assert.ok(SOURCES[s.doc] && s.paragraph.trim(), i.id);
  }
});

test("at most 13 firm questions, and each one changes at least one item", () => {
  assert.ok(FIRM_QUESTIONS.length <= 13);
  for (const q of FIRM_QUESTIONS) {
    assert.ok(items.some((i) => i.appliesTo.decidedBy?.question === q.id || i.maybeExempt?.question === q.id) || q.id === MAIN_BUSINESS, q.id);
  }
});

test("every firm question offers Not sure, and items only use answers it offers", () => {
  for (const q of FIRM_QUESTIONS) {
    const offered = q.options.map((o) => o.value);
    assert.ok(offered.includes("not-sure"), q.id);
    for (const i of items) {
      const d = i.appliesTo.decidedBy;
      if (d?.question === q.id) for (const a of d.appliesWhen) assert.ok(offered.includes(a), i.id);
    }
  }
});

test("each asset band needs either the cyber audit or the self-certificate, never both", () => {
  const bands = FIRM_QUESTIONS.find((q) => q.id === "aum-band")!.options.map((o) => o.value);
  const when = (id: string) =>
    items.find((i) => i.id === id)!.appliesTo.decidedBy!.appliesWhen as readonly string[];
  for (const b of bands.filter((x) => x !== "not-sure")) {
    assert.notEqual(when("cyber-audit").includes(b), when("cyber-self-certificate").includes(b), b);
  }
});

test("items waiting for SEBI have no steps; every other item has some", () => {
  for (const i of items) {
    assert.equal(i.steps.length === 0, i.status === "Waiting for SEBI details", i.id);
  }
});

test("steps are complete, unique, and depend only on earlier steps", () => {
  for (const i of items) {
    const seen = new Set<string>();
    for (const s of i.steps) {
      assert.ok(s.action && s.suggestedRole && s.evidence, `${i.id}/${s.id}`);
      assert.ok(!seen.has(s.id), `${i.id}/${s.id} repeated`);
      for (const d of s.dependsOn) assert.ok(seen.has(d), `${i.id}/${s.id} needs ${d}`);
      seen.add(s.id);
    }
  }
});

test("open questions are in order, none twice, and every one is linked from an item", () => {
  const numbers = OPEN_QUESTIONS.map((q) => q.number);
  assert.deepEqual(numbers, [...new Set(numbers)].sort((a, b) => a - b));
  const linked = new Set(items.flatMap((i) => [...(i.openQuestions ?? []), ...(i.alsoFor?.openQuestion ? [i.alsoFor.openQuestion] : [])]));
  for (const q of OPEN_QUESTIONS) assert.ok(linked.has(q.number), `question ${q.number}`);
  for (const n of linked) assert.ok(numbers.includes(n), `link to missing question ${n}`);
});

test("no question gets lost: each number is open, or answered with a source and its words", () => {
  const open = OPEN_QUESTIONS.map((q) => q.number);
  const answered = ANSWERED_QUESTIONS.map((q) => q.number);
  const last = Math.max(...open, ...answered);
  assert.deepEqual([...open, ...answered].sort((a, b) => a - b), Array.from({ length: last }, (_, i) => i + 1));
  assert.deepEqual(answered, [2, 9, 18, 19, 20, 36, 43, 45, 47, 55, 57, 58]);
  for (const q of ANSWERED_QUESTIONS) {
    assert.ok(q.question.endsWith("?") && q.answer.length > 15, `question ${q.number}`);
    if (q.partOf) assert.ok(open.includes(q.partOf), `question ${q.number}`);
    else assert.ok(q.sources.length && q.sources.every((s) => s.quote), `question ${q.number}`);
  }
});

test("every open question says what we do until an officer decides, and why", () => {
  for (const q of OPEN_QUESTIONS) {
    assert.ok(q.choice.length > 5 && q.why.length > 15, `question ${q.number}`);
    assert.doesNotMatch(q.question, /Until (you|then)/, `question ${q.number}: the choice has its own field`);
    assert.ok(q.sources.length > 0, `question ${q.number}`);
  }
});

test("an item that needs an officer decision says which question", () => {
  for (const i of items) {
    if (i.status === "Needs officer decision") assert.ok(i.openQuestions?.length, i.id);
  }
});

test("new rules say what changed, and all dates are real", () => {
  for (const i of items) {
    if (i.type === "New rule" && i.label === "Required by SEBI") assert.ok(i.change, i.id);
    for (const d of [i.startsOn, i.endsOn]) if (d) assert.ok(isValidDate(d), i.id);
    if (i.period.kind === "fixed-date") assert.ok(isValidDate(i.period.date), i.id);
  }
});

test("only items read from a copy are marked as a copy", () => {
  for (const i of items) {
    const allOfficial = i.sources.every((s) => SOURCES[s.doc].readFrom.startsWith("official "));
    if (i.status === "Checked against official text") assert.ok(allOfficial, i.id);
    if (i.status === "Checked against a copy") assert.ok(!allOfficial, i.id);
  }
});
