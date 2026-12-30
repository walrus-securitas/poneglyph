/* Rule Replay. Every expected answer below was worked out by hand from the
   sources and a printed calendar, before the code was written.
   B breach, O officer decision, C cannot decide, N no breach found, - no such rule */
import { test } from "node:test";
import assert from "node:assert/strict";
import { formatDate } from "@/lib/compliance-calendar/engine";
import { notReplayed, replay, replayAll, replayTopics } from "@/lib/rule-lab/replay";
import { LAB_RULES } from "@/lib/rule-lab/rules";
import { SAMPLE_CASES, SAMPLE_FIRM } from "@/lib/rule-lab/sample-cases";
import type { Verdict } from "@/lib/rule-lab/types";

const SHORT: Record<Verdict, string> = {
  Breach: "B",
  "Needs officer decision": "O",
  "Cannot decide (information missing)": "C",
  "No breach found in these checks": "N",
};
const short = (v: Verdict | null) => (v ? SHORT[v] : "-");
const run = (id: string) => replay(SAMPLE_CASES.find((c) => c.id === id)!);

/** case: [old, new, last day under the old rule, last day under the new rule] */
const EXPECTED: Record<string, [string, string, string?, string?]> = {
  /* 2020 Regulations 22(7): 7 working days. 2026 Regulations 15(2)(f): 15 calendar days */
  "change-1": ["N", "N", "2026-02-11", "2026-02-17"],
  "change-2": ["B", "O", "2026-03-25", "2026-03-31"],
  "change-3": ["B", "B", "2025-11-12", "2025-11-18"],
  /* 28 January, or 29 January without Republic Day. Filed on 29 January, so question 1 decides.
     The new rule's 15 calendar days are met, but the older circular's 7 working days raise it again */
  "change-4": ["O", "O", "2026-01-28", "2026-02-03"],
  "change-5": ["B", "O", "2026-06-23", "2026-06-27"],
  "change-6": ["C", "C", "2025-08-19", "2025-08-23"], // 20 August without 15 August
  "change-7": ["B", "B", "2026-09-30", "2026-10-06"],
  /* 2026 Regulations 4(a)(iv)(c): Rs 50 lakh free of any pledge. Not in the 2020 Regulations */
  "liquid-1": ["-", "N"],
  "liquid-2": ["-", "B"],
  "liquid-3": ["-", "N"], // exactly the limit: "at least"
  "liquid-4": ["-", "C"],
  /* 2020 Regulations 23(2) and 24(1)(b). 2026 Regulations 16(3) to (6) */
  "minimum-1": ["N", "N"],
  "minimum-2": ["B", "B"],
  "minimum-3": ["N", "N"],
  "minimum-4": ["O", "O"],
  "minimum-5": ["N", "B"],
  "minimum-6": ["N", "O"],
  "minimum-7": ["N", "N"],
  "minimum-8": ["B", "B"],
  "minimum-9": ["N", "N"],
  /* 2026 Regulations 15(2)(g): every year within six months */
  "yearly-1": ["-", "N", undefined, "2024-09-30"],
  "yearly-2": ["-", "B", undefined, "2025-09-30"],
  "yearly-3": ["-", "N", undefined, "2026-09-30"],
  /* 2020 Regulations 24(3E), first proviso. 2026 Regulations 17(1)(l) */
  "holding-1": ["N", "B"],
  "holding-2": ["N", "O"],
  "holding-3": ["N", "N"],
  "holding-4": ["B", "B"],
  /* rules that stay the same, and one that gets looser */
  "same-1": ["B", "B"],
  "same-2": ["B", "B"],
  "same-3": ["B", "B"],
  "same-4": ["B", "B"],
  "same-5": ["N", "N"],
  "looser-1": ["B", "N"],
};

test("every sample case has an expected answer, and there are about 30", () => {
  assert.deepEqual(SAMPLE_CASES.map((c) => c.id).sort(), Object.keys(EXPECTED).sort());
  assert.ok(SAMPLE_CASES.length >= 28 && SAMPLE_CASES.length <= 36);
});

for (const [id, [before, after, oldDay, newDay]] of Object.entries(EXPECTED)) {
  test(`replay ${id}: old ${before}, new ${after}`, () => {
    const r = run(id);
    assert.deepEqual([short(r.old.verdict), short(r.new.verdict)], [before, after]);
    const day = (when: "Old rule" | "New rule") => r.timeline.find((t) => t.kind === when)?.date;
    if (oldDay) assert.equal(day("Old rule"), oldDay);
    if (newDay) assert.equal(day("New rule"), newDay);
  });
}

test("a case is called changed only when the result differs", () => {
  const changed = replayAll().filter((r) => r.changed).map((r) => r.case.id).sort();
  assert.deepEqual(changed, ["change-2", "change-5", "holding-1", "holding-2", "liquid-2", "liquid-4", "looser-1", "minimum-5", "minimum-6", "yearly-2"]);
});

test("every case explains both sides with a rule, a source and a quote", () => {
  for (const r of replayAll()) {
    assert.ok(r.reason.length > 20, r.case.id);
    for (const side of [r.old, r.new]) {
      for (const x of side.results) {
        assert.ok(x.rule.says.length > 20, r.case.id);
        assert.ok(x.sources.length && x.sources.every((s) => s.quote && s.paragraph), `${r.case.id} ${x.rule.id}`);
      }
    }
    assert.equal(r.new.results.length > 0, true, r.case.id);
  }
});

test("a blank date gives 'Cannot decide' and is named", () => {
  const r = run("change-6");
  assert.deepEqual(r.old.missing, ["Told SEBI on"]);
  assert.deepEqual(run("liquid-4").new.missing, ["Liquid assets that are not pledged"]);
});

test("unclear results name the question for the officer", () => {
  assert.deepEqual(run("change-2").new.questions, [6]);
  assert.deepEqual(run("minimum-4").old.questions, [38]);
  assert.deepEqual(run("minimum-6").new.questions, [12]);
  assert.deepEqual(run("holding-2").new.questions, [13]);
  assert.deepEqual([run("same-2").old.verdict, run("same-2").new.verdict], ["Breach", "Breach"]);
});

test("timelines run in date order and end with the days the new rule counts from", () => {
  for (const r of replayAll()) {
    const days = r.timeline.map((t) => t.date);
    assert.deepEqual(days, [...days].sort(), r.case.id);
    assert.ok(r.timeline.length >= 2, r.case.id);
    assert.ok(r.timeline.every((t) => !/ on$/.test(t.text)), r.case.id);
  }
  const old = run("minimum-5").timeline;
  assert.deepEqual(old.map((t) => t.date), ["2018-07-02", "2027-04-01", "2028-03-31"]);
  assert.match(old[2].text, /extra time/i);
  /* the extra time is only for investments made before the 2020 Regulations */
  assert.deepEqual(["holding-1", "holding-2", "holding-3", "holding-4"].map((id) => run(id).timeline.some((t) => /extra time/i.test(t.text))), [true, false, false, false]);
});

test("each changed rule says from when, who is affected and how to fix it", () => {
  const topics = replayTopics();
  assert.equal(topics.reduce((n, t) => n + t.replays.length, 0), SAMPLE_CASES.length);
  const by = Object.fromEntries(topics.map((t) => [t.id, t]));
  assert.equal(by.liquid.startsOn, "2027-04-01");
  assert.equal(by.liquid.extraTimeEnds, "2028-03-31");
  assert.equal(by.holding.extraTimeEnds, "2030-03-31");
  assert.equal(by.change.startsOn, "2027-04-01");
  assert.equal(by.change.extraTimeEnds, null);
  for (const t of topics) {
    assert.ok(t.who.length > 5, t.id);
    assert.ok(t.steps.length > 0, t.id);
  }
  assert.match(by.minimum.who, /made before 16 January 2020/);
  assert.match(by.change.changes[0].oldRule, /7 working days/);
  assert.match(by.change.changes[0].newRule, /15 calendar days/);
  assert.deepEqual(topics.filter((t) => !t.changes.length).map((t) => t.id), ["same"]);
});

test("rules that change but were not replayed are listed by name", () => {
  const rest = notReplayed();
  const titles = rest.map((i) => i.title).join("; ");
  assert.match(titles, /Work.*in India|inside India/i);
  assert.ok(rest.every((i) => i.change && i.startsOn! >= "2027-04-01"));
  assert.ok(!rest.some((i) => i.id === "liquid-assets"));
});

test("moving the start or the length of a rule in the data moves the replay", () => {
  const c = SAMPLE_CASES.find((x) => x.id === "liquid-2")!;
  const looser = LAB_RULES.filter((r) => r.subject !== "liquid");
  assert.equal(replay(c, looser).new.verdict, null);
});

test("the replay never says a firm is safe or compliant", () => {
  assert.doesNotMatch(JSON.stringify(replayAll().map((r) => [r.reason, r.timeline, r.old.results.map((x) => x.why)])), /\bsafe\b|\bcompliant\b|guarantee/i);
  assert.match(SAMPLE_FIRM.name, /made up/i);
  assert.equal(formatDate("2027-04-01"), "1 April 2027");
});
