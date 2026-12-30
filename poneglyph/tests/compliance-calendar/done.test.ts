/* Marking a duty done: who, when and the proof; undo and history; and a duty
   that repeats comes back for its next period. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildBrief } from "@/lib/compliance-calendar/brief";
import { addDone, doneFor, doneNow, historyOf, type DoneRecord } from "@/lib/compliance-calendar/done";
import { EXCHANGE_DAYS } from "@/lib/compliance-calendar/holidays";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { buildView, nextEntry } from "@/lib/compliance-calendar/view";

const TODAY = "2026-12-25";
const NOW = { at: "2026-12-25T10:00:00.000Z", today: TODAY };
const titles = new Map(ALL_ITEMS.map((i) => [i.id, i.title]));
const ask = (over: object = {}) => ({ key: "monthly-report:2026-11-30", covers: "For November 2026", what: "Done", by: "A. Officer", on: "2026-12-05", note: "Receipt 123, in the filing folder", ...over });
const view = (today: string, done: readonly string[] = []) => buildView(ALL_ITEMS, {}, today, EXCHANGE_DAYS, new Set(done));
const monthly = ALL_ITEMS.find((i) => i.period.kind === "after-period-end" && i.period.every === "month" && !i.startsOn && !i.endsOn)!;

test("a duty of this month is done, and the next month still asks for it", () => {
  const before = view(TODAY);
  const mine = before.windowRows.filter((r) => r.kind === "Deadline" && r.entry.item === monthly);
  assert.ok(mine.length >= 2, "more than one month of a monthly duty");
  const after = view(TODAY, [mine[0].key]);
  assert.deepEqual(after.windowRows.filter((r) => r.kind === "Deadline" && r.entry.item === monthly).map((r) => r.key), mine.slice(1).map((r) => r.key));
  assert.equal(after.deadlineCount, before.deadlineCount - 1);
  assert.deepEqual(after.counts, before.counts, "it stays under All duties");
});

test("a done deadline is not overdue, not the next one and not in the brief", () => {
  const before = view(TODAY);
  const last = before.overdue[0];
  assert.ok(!view(TODAY, [last.key]).overdue.some((e) => e.key === last.key));
  assert.notEqual(view(TODAY, [before.nextDeadline!.key]).nextDeadline!.key, before.nextDeadline!.key);
  const [open, done] = [[], [last.key, before.nextDeadline!.key]].map((d) => buildBrief(ALL_ITEMS, {}, TODAY, EXCHANGE_DAYS, new Set(d)));
  assert.equal(done.overdue.length, open.overdue.length - 1);
  assert.ok(!done.rows.some((r) => r.key === before.nextDeadline!.key));
});

test("no more preparation for a later deadline that is done", () => {
  const p = view(TODAY).windowRows.find((r) => r.kind === "Prepare" && r.entry)!;
  assert.ok(p.kind === "Prepare" && !view(TODAY, [p.entry!.key]).windowRows.some((r) => r.key === p.key));
});

test("each kind of duty has a key for its period", () => {
  const dated = nextEntry(monthly, TODAY, EXCHANGE_DAYS)!;
  assert.equal(doneFor(monthly, dated, TODAY)!.key, dated.key);
  const event = ALL_ITEMS.find((i) => i.period.kind === "after-event")!;
  assert.equal(doneFor(event, null, TODAY), null, "an event needs its day");
  assert.deepEqual(doneFor(event, null, TODAY, "2026-12-20"), { key: `${event.id}:on:2026-12-20`, covers: "It happened on 20 December 2026" });
  const yearly = ALL_ITEMS.find((i) => i.period.kind === "repeats" && i.period.every === "financial year")!;
  assert.deepEqual([doneFor(yearly, null, "2027-03-31")!.key, doneFor(yearly, null, "2027-04-01")!.key], [`${yearly.id}:2027-03-31`, `${yearly.id}:2028-03-31`], "it returns on 1 April");
  assert.equal(doneFor(yearly, null, TODAY)!.covers, "For FY 2026-27");
  const always = ALL_ITEMS.find((i) => i.period.kind === "ongoing")!;
  assert.equal(doneFor(always, null, TODAY)!.key, `${always.id}:once`);
});

test("every key the calendar can make is accepted", () => {
  for (const i of ALL_ITEMS) {
    const f = doneFor(i, nextEntry(i, TODAY, EXCHANGE_DAYS), TODAY, "2026-12-20")!;
    assert.equal(addDone([], ask({ ...f, on: TODAY }), titles, NOW).length, 1, f.key);
  }
});

test("done, undo and done again keep the whole history", () => {
  const key = `${monthly.id}:2026-11-30`;
  let list: DoneRecord[] = addDone([], ask({ key }), titles, NOW);
  assert.deepEqual([...doneNow(list).keys()], [key]);
  assert.deepEqual([list[0].title, list[0].by, list[0].on, list[0].note], [monthly.title, "A. Officer", "2026-12-05", "Receipt 123, in the filing folder"]);
  assert.throws(() => addDone(list, ask({ key }), titles, NOW), /already marked done/);
  list = addDone(list, ask({ key, what: "Undone", note: "Wrong month", on: TODAY }), titles, NOW);
  assert.equal(doneNow(list).size, 0);
  assert.throws(() => addDone(list, ask({ key, what: "Undone" }), titles, NOW), /not marked done/);
  list = addDone(addDone(list, ask({ key }), titles, NOW), ask({ key: `${monthly.id}:2026-10-31` }), titles, NOW);
  assert.deepEqual(historyOf(list, key).map((r) => [r.key.slice(-10), r.what]), [["2026-10-31", "Done"], ["2026-11-30", "Done"], ["2026-11-30", "Undone"], ["2026-11-30", "Done"]]);
});

test("no name, no proof, no true day or no such duty: refused", () => {
  const key = `${monthly.id}:2026-11-30`;
  const no = (over: object, why: RegExp) => assert.throws(() => addDone([], ask({ key, ...over }), titles, NOW), why);
  no({ by: " " }, /your name/); no({ note: "" }, /the proof/); no({ on: "2026-12-26" }, /future/); no({ on: "2026-02-30" }, /the day/); no({ what: "Deleted" }, /does not know/);
  no({ key: "made-up:once" }, /not in the calendar/); no({ key: "../x:once" }, /not a duty/); no({ key: monthly.id }, /not a duty/);
  const event = ALL_ITEMS.find((i) => i.period.kind === "after-event")!.id;
  no({ key: `${event}:on:2026-12-10` }, /before it happened/); no({ key: `${event}:on:2027-01-10` }, /future/);
  assert.throws(() => addDone([], null, titles, NOW), /does not know/);
});
