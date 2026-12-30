/* FATCA and CRS. Expected dates come from rule 239(9) of the Income-tax Rules,
   2026 (every calendar year, by 31 May of the following year) and section 508(8)
   of the Income-tax Act, 2025 (ten days to correct a mistake). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { datesFor, deadlineAfter, placeOf } from "@/lib/compliance-calendar/engine";
import { DOCUMENTS } from "@/lib/compliance-calendar/documents";
import { FIRM_QUESTIONS, type FirmAnswer } from "@/lib/compliance-calendar/firm-questions";
import { ALL_ITEMS, TOPICS } from "@/lib/compliance-calendar/items";
import { OPEN_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import { expand, REGISTER } from "@/lib/compliance-calendar/paragraphs";
import { planSteps } from "@/lib/compliance-calendar/plan";
import { buildView, coversText, rowLabel } from "@/lib/compliance-calendar/view";

const TODAY = "2026-12-23";
const item = (id: string) => {
  const found = ALL_ITEMS.find((i) => i.id === id);
  assert.ok(found, `no item ${id}`);
  return found;
};

test("yearly report: calendar year 2026 is due on 31 May 2027", () => {
  const dates = datesFor(item("fatca-form-166"), TODAY, "2029-12-31", null);
  assert.deepEqual(dates.map((e) => [e.covers, e.due, e.suggested]), [
    ["calendar year 2026", "2027-05-31", null], // Monday
    ["calendar year 2027", "2028-05-31", null],
    ["calendar year 2028", "2029-05-31", null],
  ]);
  assert.equal(coversText(dates[0]), "For calendar year 2026");
  /* still there on the day itself, then the next year */
  const first = (today: string) => datesFor(item("fatca-form-166"), today, "2029-12-31", null)[0].due;
  assert.deepEqual([first("2027-05-31"), first("2027-06-01")], ["2027-05-31", "2028-05-31"]);
});

test("a firm that must file but has nothing to report sends a nil statement", () => {
  assert.match(item("fatca-form-166").duty, /no client account to report, send a nil statement/i);
  assert.equal(item("fatca-form-166").onlyIf, undefined);
});

test("whether a PMS firm must report is left to the officer, with the reason", () => {
  for (const id of ["fatca-form-166", "fatca-systems", "fatca-correct-report"]) {
    assert.equal(item(id).status, "Needs officer decision", id);
    assert.ok(item(id).openQuestions?.includes(22), id);
  }
  assert.match(OPEN_QUESTIONS.find((q) => q.number === 22)!.question, /238\(5\)\(f\)/);
  const [e] = datesFor(item("fatca-form-166"), TODAY, "2027-12-31", null);
  assert.equal(rowLabel(item("fatca-form-166"), e), "Needs officer decision");
});

/* Rule 238(5)(f): a firm is left out if it is a financial institution only because
   it advises, manages portfolios or trades for customers whose money and securities
   are held in the customer's name with another financial institution. */
test("the question about the client's own name decides if Form 166 is probably not needed, and never hides it", () => {
  const q = FIRM_QUESTIONS.find((x) => x.id === "client-name-only")!;
  assert.equal(q.question, "Are all client money and securities held in the client's own name with a bank or custodian, and is portfolio management your only such business?");
  const report = item("fatca-form-166");
  const [e] = datesFor(report, TODAY, "2027-12-31", null);
  const label = (a?: FirmAnswer) => rowLabel(report, e, a ? { "client-name-only": a } : {});
  assert.equal(label("yes"), "Probably exempt, confirm with your tax adviser");
  for (const a of ["no", "not-sure", undefined] as const) assert.equal(label(a), "Needs officer decision", String(a));
  for (const a of ["yes", "no", "not-sure"] as const) {
    const v = buildView(ALL_ITEMS, { "client-name-only": a }, "2027-05-01", null);
    assert.deepEqual(v.hidden, [], a);
    assert.ok(v.windowRows.some((r) => r.kind === "Deadline" && r.entry.item === report && r.date === "2027-05-31"), a);
  }
  /* the exemption does not touch the client declarations, which SEBI asks of every firm */
  assert.deepEqual(ALL_ITEMS.filter((i) => i.maybeExempt).map((i) => i.id), ["fatca-form-166", "fatca-correct-report"]);
});

test("the unofficial copy of the guidance note is marked NOT VERIFIED and creates no duty", () => {
  const note = DOCUMENTS.find((d) => d.id === "gov-fatca-note")!;
  assert.match(note.copy ?? "", /^https:\/\/taxguru\.in\//);
  assert.match(note.note ?? "", /NOT VERIFIED/);
  assert.equal(note.verdict, "No PMS duties");
  assert.ok(item("fatca-form-166").notes!.some((n) => /^NOT VERIFIED/.test(n) && /2\.3\.3/.test(n)));
  assert.ok(item("fatca-form-166").sources.every((s) => /^(IT-|FATCA-NOV)/.test(s.doc)));
  assert.ok(item("fatca-form-166").sources.some((s) => /deposited in the name of the customer with a financial institution/.test(s.quote ?? "")));
  /* no other document may rest on an unofficial copy without saying so */
  for (const d of DOCUMENTS) if (d.copy) assert.match(d.note ?? "", /NOT VERIFIED/, d.id);
});

test("that decision comes first, at least three months before the deadline", () => {
  const plan = [...planSteps(item("fatca-form-166"), { deadline: "2027-05-31" }, TODAY, null).values()];
  assert.equal(plan[0].step.id, "decide");
  assert.equal(plan[0].date, "2027-02-08"); // Monday, 16 weeks earlier
  assert.ok(buildView(ALL_ITEMS, {}, TODAY, null).windowRows.some((r) => r.kind === "Prepare" && r.item.id === "fatca-form-166"));
});

test("a mistake found in the report: ten calendar days to correct it", () => {
  const due = (day: string) => {
    const d = deadlineAfter(item("fatca-correct-report"), day, null);
    return d.kind === "date" ? d.due : d.kind;
  };
  assert.deepEqual([due("2027-06-01"), due("2027-06-25")], ["2027-06-11", "2027-07-05"]);
});

test("client tax forms: no day count of their own, so no invented date", () => {
  for (const id of ["fatca-self-certification", "fatca-systems"]) {
    assert.equal(placeOf(item(id)), "no-exact-date", id);
    assert.equal(item(id).period.kind, "ongoing", `${id}: neither circular asks for it at a set interval`);
  }
});

test("the portal for Form 166 is marked as not confirmed", () => {
  assert.ok(item("fatca-form-166").filing!.some((f) => f.kind === "not-confirmed"));
});

test("every paragraph of the SEBI circulars and tax rules 238 to 240 is marked", () => {
  const outline = (doc: string) => expand(REGISTER.find((r) => r.doc === doc)!.outline);
  for (let n = 1; n <= 10; n++) assert.ok(outline("FATCA-NOV-2026").includes(String(n)), `2026 paragraph ${n}`);
  for (let n = 1; n <= 9; n++) assert.ok(outline("FATCA-FEB-2024").includes(String(n)), `2024 paragraph ${n}`);
  for (const [rule, last] of [[238, 16], [239, 13], [240, 9]]) {
    for (let n = 1; n <= last; n++) assert.ok(outline("IT-RULES-2026").includes(`${rule}(${n})`), `rule ${rule}(${n})`);
  }
});

test("SEBI's 2018 FATCA circular is recorded as limited to custodians", () => {
  const d = DOCUMENTS.find((x) => x.number === "IMD/FPIC/CIR/P/2018/53");
  assert.equal(d?.verdict, "No PMS duties");
  assert.match(d?.reason ?? "", /custodians/i);
});

test("tax reporting has its own heading, and nothing is left as 'being added next'", () => {
  assert.ok(TOPICS.some((t) => t.title === "Tax reporting (FATCA and CRS)" && t.items.length === 4));
  assert.deepEqual(DOCUMENTS.filter((d) => /being added next/i.test(d.pending ?? "")).map((d) => d.id), []);
});
