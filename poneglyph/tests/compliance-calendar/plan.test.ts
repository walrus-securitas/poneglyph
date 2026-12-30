import { test } from "node:test";
import assert from "node:assert/strict";
import { datesFor, deadlineAfter, placeOf, laterDeadlines } from "@/lib/compliance-calendar/engine";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { planSteps, timingText } from "@/lib/compliance-calendar/plan";
import { SOURCES } from "@/lib/compliance-calendar/sources";
import { aimFor, stepDateText } from "@/lib/compliance-calendar/view";

const TODAY = "2026-12-23";
const item = (id: string) => ALL_ITEMS.find((i) => i.id === id)!;
const isWeekday = (d: string) => ![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay());
const needsPlan = ALL_ITEMS.filter(
  (i) =>
    i.steps.length > 0 &&
    (placeOf(i) === "dated" ||
      (i.period.kind === "after-event" && i.period.unit !== "hours") ||
      (i.period.kind === "ongoing" && i.startsOn))
);

test("every step with a deadline or start date to count from has a timing", () => {
  for (const i of needsPlan) {
    assert.deepEqual(Object.keys(i.timing ?? {}).sort(), i.steps.map((s) => s.id).sort(), i.id);
  }
});

test("items with no deadline get no suggested dates", () => {
  assert.deepEqual(ALL_ITEMS.filter((i) => i.timing && !needsPlan.includes(i)).map((i) => i.id), []);
});

test("every suggested date is marked as our suggestion", () => {
  for (const i of needsPlan) for (const t of Object.values(i.timing!)) assert.equal(t.label, "Our suggestion", i.id);
});

test("steps are on weekdays, in order, and never after the deadline", () => {
  for (const i of needsPlan) {
    const runs: { aim: string; plan: ReturnType<typeof planSteps>; later?: Map<string, string> }[] =
      i.period.kind === "ongoing"
        ? [{ aim: i.startsOn!, plan: planSteps(i, {}, TODAY, null) }]
        : i.period.kind === "after-event"
          ? ["2027-05-03", "2027-08-31", "2027-12-24"].flatMap((event) => {
              const r = deadlineAfter(i, event, null);
              const due = r.kind === "date" ? (r.suggested ?? r.due) : null;
              const later = new Map(laterDeadlines(i, event, null).map((l) => [l.id, l.suggested ?? l.due]));
              return due ? [{ aim: due, later, plan: planSteps(i, { deadline: due, event, later }, TODAY, null) }] : [];
            })
          : datesFor(i, TODAY, "2030-12-31", null).map((e) => ({ aim: aimFor(e), plan: planSteps(i, { deadline: aimFor(e) }, TODAY, null) }));
    for (const run of runs) {
      const { aim, plan } = run;
      assert.equal(plan.size, i.steps.length, i.id);
      for (const s of i.steps) {
        const d = plan.get(s.id)!.date;
        const own = run.later?.get(i.timing![s.id].of ?? "") ?? aim;
        assert.ok(d <= own, `${i.id}.${s.id} ${d} is after ${own}`);
        assert.ok(isWeekday(d) || i.period.kind === "after-event", `${i.id}.${s.id} ${d}`);
        for (const b of s.dependsOn) assert.ok(plan.get(b)!.date <= d, `${i.id}: ${b} after ${s.id}`);
      }
    }
  }
});

test("monthly and quarterly work is never suggested before the period has ended", () => {
  for (const id of ["monthly-report", "complaints-on-website", "offsite-inspection-data", "cyber-quarterly-report", "aml-monthly-reports", "aml-other-reports"]) {
    for (const e of datesFor(item(id), TODAY, "2030-12-31", null)) {
      const end = e.key.split(":")[1];
      for (const p of planSteps(item(id), { deadline: aimFor(e) }, TODAY, null).values()) assert.ok(p.date > end, `${e.key} ${p.step.id} ${p.date}`);
    }
  }
});

test("examples: December monthly report, and the client agreement for 1 April", () => {
  const dates = (id: string, deadline?: string) => [...planSteps(item(id), { deadline }, TODAY, null).values()].map(stepDateText);
  assert.deepEqual(dates("monthly-report", "2027-01-11"), [
    "Finish by 4 January 2027",
    "Finish by 6 January 2027",
    "Finish by 8 January 2027",
    "Finish by 8 January 2027",
    "Finish by 8 January 2027", // APMI's client break-up
  ]);
  assert.deepEqual(dates("client-agreement"), ["Finish by 27 January 2027", "Start by 3 February 2027", "Finish by 3 March 2027"]);
});

test("a suggested date that has passed says start now; today's date has not passed", () => {
  const steps = (today: string) => [...planSteps(item("accessibility-audit"), { deadline: "2027-01-29" }, today, null).values()].map(stepDateText);
  assert.deepEqual(steps(TODAY), [
    "Should have started by 20 November 2026. Start now.",
    "Should have started by 4 December 2026. Start now.",
    "Start by 1 January 2027",
    "Finish by 26 January 2027",
  ]);
  assert.equal(steps("2027-01-26")[3], "Finish by 26 January 2027");
});

test("big changes get several weeks; regular monthly filings only a few days", () => {
  const weeks = (id: string, by: string) => {
    const first = [...planSteps(item(id), { deadline: null }, TODAY, null).values()].map((p) => p.date).sort()[0];
    return (Date.parse(by) - Date.parse(first)) / (7 * 86_400_000);
  };
  for (const id of ["regulations-replaced", "net-worth-definition", "key-people", "client-agreement"]) {
    assert.ok(weeks(id, "2027-04-01") >= 6, id);
  }
  assert.ok(weeks("advertisement-code", "2027-04-08") >= 6);
  for (const t of Object.values(item("monthly-report").timing!)) assert.ok(t.unit === "working days" && t.amount <= 5);
});

test("event steps never come before the event, and read sensibly without a date", () => {
  const plan = planSteps(item("cyber-vapt-report"), { deadline: "2027-05-28", event: "2027-05-26" }, TODAY, null);
  for (const p of plan.values()) assert.ok(p.date >= "2027-05-26");
  const [log, resolve] = item("grievance").steps;
  assert.equal(timingText(item("grievance"), log), "Finish by: the day it happens");
  assert.equal(timingText(item("grievance"), resolve), "Finish by: 3 working days before the deadline");
  const last = { ...item("grievance"), timing: { [resolve.id]: { ...item("grievance").timing![resolve.id], amount: 0 } } };
  assert.equal(timingText(last, resolve), "Finish by: the deadline");
});

/* ── where to file ── */

test("every item with steps says where to file, or that it is not confirmed", () => {
  for (const i of ALL_ITEMS) assert.equal((i.filing?.length ?? 0) > 0, i.steps.length > 0, i.id);
});

test("a named filing place cites a source the item uses, and only named places have links", () => {
  for (const { id, filing } of ALL_ITEMS) {
    for (const f of filing ?? []) {
      if (f.kind !== "named") continue;
      assert.ok(SOURCES[f.source.doc], id);
      /* a manual or a KYC agency's page may say how to file, but is never a source for the duty */
      if (SOURCES[f.source.doc].howOnly) continue;
      assert.ok(item(id).sources.some((s) => s.doc === f.source.doc), `${id} does not cite ${f.source.doc}`);
    }
  }
});
