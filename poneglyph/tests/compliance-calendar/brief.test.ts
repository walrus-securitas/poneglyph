/* The printable brief. It must say the same as the calendar, only shorter.
   Dates below were worked out by hand from a 2026 and a 2027 calendar. */
import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Brief } from "@/app/compliance-brief/Brief";
import { buildBrief } from "@/lib/compliance-calendar/brief";
import { EXCHANGE_DAYS } from "@/lib/compliance-calendar/holidays";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { FIRM_QUESTIONS } from "@/lib/compliance-calendar/firm-questions";
import { SOURCES } from "@/lib/compliance-calendar/sources";
import { finishWeeks } from "@/lib/compliance-calendar/types";
import { buildView } from "@/lib/compliance-calendar/view";

const TODAY = "2026-12-24";
const brief = (today = TODAY, answers = {}) => buildBrief(ALL_ITEMS, answers, today, EXCHANGE_DAYS);
const text = (date = TODAY) => renderToStaticMarkup(createElement(Brief, { date })).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");

test("the brief leaves nothing out that the calendar shows as overdue, due, starting or to decide", () => {
  for (const today of [TODAY, "2027-02-15", "2027-04-01", "2027-06-01", "2028-01-10"]) {
    const v = buildView(ALL_ITEMS, {}, today, EXCHANGE_DAYS);
    const b = brief(today);
    assert.deepEqual(b.overdue.map((r) => r.date), [...v.overdue, ...v.overdueOlder].map((e) => e.due), today);
    assert.deepEqual(b.rows.map((r) => [r.kind, r.date]), v.windowRows.map((r) => [r.kind, r.date]), today);
    assert.deepEqual(b.decisions.map((d) => d.number), v.decisions.map((d) => d.question.number), today);
    assert.equal(b.otherDecisions, v.decisionsLater.length);
    assert.deepEqual(b.changes.map((c) => c.date), v.bigChanges.filter((c) => c.date >= today && c.items.length).map((c) => c.date), today);
    assert.equal(b.waiting.length, v.waiting.length);
  }
});

test("each deadline has every step with its date, and the person unless it is the compliance officer", () => {
  const r = brief().rows.find((x) => x.title === "Monthly report to SEBI and APMI")!;
  assert.deepEqual([r.kind, r.date], ["Deadline", "2027-01-11"]);
  assert.ok(r.notes.includes("December 2026 report"));
  assert.equal(r.steps.length, 5);
  assert.match(r.steps[0], /^By 4 January 2027: Take assets under management .* \(Operations\)$/);
  assert.equal(r.steps[1], "By 6 January 2027: Compare the figures with last month and with the books");
  assert.match(r.steps[2], /^By 8 January 2027: File with SEBI/);
  for (const x of brief().rows) for (const s of x.steps) assert.match(s, /^(By|Start by|Start now \(planned for|Same steps as for) \d+ \w+ \d{4}(\):|[,:]) /, x.title);
});

test("a monthly duty's second date in the list gives its own dates for the same steps", () => {
  const [, second] = brief().rows.filter((x) => x.title === "Monthly report to SEBI and APMI");
  /* 7 working days from 1 February 2027, a Monday: 9 February. Then 5, 3 and 1 working days back */
  assert.equal(second.date, "2027-02-09");
  assert.deepEqual(second.steps, ["Same steps as for 11 January 2027, by 2, 4, 8, 8 and 8 February 2027"]);
  /* dates in two months are written out */
  const [, late] = brief("2027-03-15").rows.filter((x) => x.title === "Complaints data on your website");
  assert.deepEqual([late.date, late.steps], ["2027-05-07", ["Same steps as for 7 April 2027, by 4, 5 and 6 May 2027"]]);
});

test("a step whose date has gone by says to start now", () => {
  const late = brief("2027-01-08").rows.find((x) => x.title === "Monthly report to SEBI and APMI")!;
  assert.match(late.steps[0], /^Start now \(planned for 4 January 2027\): Take assets/);
});

test("a late step is never folded into 'same steps'", () => {
  const monthly = ALL_ITEMS.find((i) => i.title === "Monthly report to SEBI and APMI")!;
  const made = { ...monthly, timing: { ...monthly.timing, figures: finishWeeks(8) } };
  const [, second] = buildBrief([made], {}, "2027-01-08", EXCHANGE_DAYS).rows.filter((r) => r.kind === "Deadline");
  assert.equal(second.date, "2027-02-09");
  assert.equal(second.steps.length, 5);
  assert.match(second.steps[0], /^Start now \(planned for 15 December 2026\): /);
});

test("a date on a weekend names the working day before it, and two readings name the later date", () => {
  const audit = brief().rows.find((x) => x.date === "2027-01-31")!;
  assert.ok(audit.notes.includes("Not a working day. Aim for 29 January 2027"), audit.notes.join(" | "));
  /* 3 working days before Friday 29 January, without Republic Day, and not before Sunday 31 January */
  assert.match(audit.steps.at(-1)!, /^By 25 January 2027: Email the reports to SEBI/);
  const clean = brief().rows.find((x) => x.date === "2027-02-24")!;
  assert.ok(clean.notes.some((n) => /^Safer date, needs officer decision\. The other reading gives 25 February 2027$/.test(n)), clean.notes.join(" | "));
});

test("a step for something later says what it is for", () => {
  const ad = brief().rows.find((x) => x.title === "New advertisement code")!;
  assert.deepEqual([ad.kind, ad.date], ["Prepare", "2027-02-10"]);
  assert.ok(ad.notes.includes("The rule starts on 8 April 2027"));
  const tax = brief().rows.find((x) => x.title.includes("Form 166"))!;
  assert.ok(tax.notes.includes("Due 31 May 2027"), tax.notes.join(" | "));
});

test("a filing needed only sometimes says so", () => {
  assert.ok(brief().rows.find((x) => x.title === "Cash and non-profit reports to FIU-IND")!.notes.some((n) => n.startsWith("Only if there were such transactions")));
});

test("a duty that depends on an open firm question says who it is for", () => {
  const audit = (a = {}) => brief(TODAY, a).overdue.find((x) => x.title.includes("Form 172"));
  assert.ok(audit()!.notes.some((n) => n.startsWith("May not apply to you. Applies to: ")), audit()!.notes.join(" | "));
});

test("rule changes: the date, the days left and every duty that starts", () => {
  const april = brief().changes.find((c) => c.date === "2027-04-01")!;
  /* 7 days left in December, then 31, 28 and 31, and 1 April */
  assert.equal(april.when, "in 98 days");
  assert.equal(april.duties.length, 16);
  assert.ok(april.duties.includes("Client agreement contents"));
  assert.ok(!brief().changes.some((c) => c.date < TODAY));
});

test("every row and decision names its main source with the paragraph and the others by number, and the list holds each once", () => {
  const b = brief();
  for (const r of [...b.overdue, ...b.rows.filter((x) => x.kind !== "Rule starts"), ...b.decisions]) assert.ok(r.cited.main && r.cited.main.paragraphs.length, JSON.stringify(r));
  const used = new Set([...b.overdue, ...b.rows, ...b.changes, ...b.decisions].flatMap((r) => [...(r.cited.main ? [r.cited.main.n] : []), ...r.cited.also]));
  assert.deepEqual([...used].sort((x, y) => x - y), b.sources.map((s) => s.n));
  assert.deepEqual(b.sources.map((s) => s.n), b.sources.map((_, i) => i + 1));
  assert.equal(new Set(b.sources.map((s) => s.source.id)).size, b.sources.length);
  const { main } = b.rows.find((x) => x.title === "Monthly report to SEBI and APMI")!.cited;
  assert.equal(b.sources[main!.n - 1].source, SOURCES["MC-2025"]);
  assert.deepEqual(main!.paragraphs, ["SEBI filing: 5.1.1 to 5.1.4, Annexure 5A", "APMI filing: 5.6.6"]);
  /* a duty with several sources does not lose the others */
  for (const e of buildView(ALL_ITEMS, {}, TODAY, EXCHANGE_DAYS).overdue) {
    const { cited } = b.overdue.find((r) => r.key === e.key)!;
    assert.equal(1 + cited.also.length, new Set(e.item.sources.map((s) => s.doc)).size, e.key);
  }
});

test("answers about the firm hide the same duties as in the calendar", () => {
  const no = Object.fromEntries(FIRM_QUESTIONS.map((q) => [q.id, q.options.find((o) => o.label === "No")?.value ?? "not-sure"]));
  no["runs-pms"] = "yes";
  assert.equal(brief(TODAY, no).rows.length, buildView(ALL_ITEMS, no, TODAY, EXCHANGE_DAYS).windowRows.length);
  assert.ok(brief(TODAY, no).hidden > 0);
});

test("the page: draft notice, five parts with counts, a print button, and no promise", () => {
  const page = text();
  for (const s of [
    "Draft. Not legal advice. Needs compliance officer review before use.",
    "Sample firm (made up)",
    "24 December 2026",
    `Overdue unless done (${brief().overdue.length})`,
    `Next 2 months, with steps (${brief().rows.length})`,
    `Upcoming rule changes (${brief().changes.length})`,
    `Decisions needed (${brief().decisions.length})`,
    `Sources (${brief().sources.length})`,
    "Print or save as PDF",
    `Firm questions answered: 0 of ${FIRM_QUESTIONS.length}`,
  ]) assert.ok(page.includes(s), s);
  assert.doesNotMatch(page, /\.\.|\S\(Source|[a-z)]Sources? \d/);
  assert.doesNotMatch(page, /\bcompliant\b|\bsafe\b|guaranteed|fully verified|\{[a-z]|undefined|NaN/);
  for (const r of [...brief().overdue, ...brief().rows]) for (const s of [r.title, ...r.notes, ...r.steps]) assert.ok(page.includes(s), `${r.title}: ${s}`);
  for (const d of brief().decisions) assert.ok(page.includes(d.question) && page.includes(d.choice), d.question);
  for (const c of brief().changes) for (const s of c.duties) assert.ok(page.includes(s), s);
});

test("without a date the page says it is reading the browser's, and shows no list", () => {
  const page = renderToStaticMarkup(createElement(Brief, {}));
  assert.match(page, /Reading today&#x27;s date from your browser/);
  assert.doesNotMatch(page, /Overdue/);
});

test("the printed brief: the space stands before the bracket, and long rule changes use the whole width", () => {
  const html = renderToStaticMarkup(createElement(Brief, { date: "2027-04-01" }));
  assert.match(html, /<span class="brief-date">7 April 2027 <b>Deadline<\/b><\/span>/);
  assert.match(html, /<ul class="brief-rows brief-wide">/);
  assert.match(readFileSync("app/compliance-brief/brief.css", "utf8"), /@media print \{[^]*\.brief-wide \{ columns: 1; \}/);
});

test("the printed brief takes smaller type by the amount of text, not by the number of entries", () => {
  const cls = (date: string) => /<article class="([^"]+)"/.exec(renderToStaticMarkup(createElement(Brief, { date })))![1];
  /* printed on 24 December 2026: in normal type 1 April 2027 ran to a third page, by one line */
  assert.equal(cls("2027-04-01"), "brief brief-many");
  assert.equal(cls("2027-03-06"), "brief brief-many");
  assert.equal(cls("2026-12-24"), "brief");
});
