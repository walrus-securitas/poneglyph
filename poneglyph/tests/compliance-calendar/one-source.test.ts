/* Every SEBI number lives once, in the data. These tests prove it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { datesFor } from "@/lib/compliance-calendar/engine";
import { DOCUMENTS, GAPS, RAW_DOCUMENTS } from "@/lib/compliance-calendar/documents";
import { FACTS } from "@/lib/compliance-calendar/facts";
import { FIRM_QUESTIONS, RAW_FIRM_QUESTIONS } from "@/lib/compliance-calendar/firm-questions";
import { ALL_ITEMS, RAW_ITEMS } from "@/lib/compliance-calendar/items";
import { ANSWERED_QUESTIONS, OPEN_QUESTIONS, RAW_ANSWERED_QUESTIONS, RAW_OPEN_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import { SOURCES } from "@/lib/compliance-calendar/sources";
import type { Fact } from "@/lib/compliance-calendar/types";
import { lastTimeText, plainDaysText, sourceStart, withinText } from "@/lib/compliance-calendar/view";
import { otherNumbers, scanCode, typedIn } from "./scan";

const ROOT = process.env.CALENDAR_ROOT ?? process.cwd();
const LIB = "lib/compliance-calendar";
const PAGES = ["app/compliance-calendar", "app/documents-covered", "app/compliance-brief"];
/** Files that hold data only. Any other file, old or new, is treated as code. */
const DATA = [
  "aif-common", "aif-facts", "aif-firm", "aif-investing", "aif-reports", "aif-schemes", "aif-shared", "aml", "conduct", "cyber", "cyber-rules", "documents", "events", "fact-kinds", "facts", "fatca", "filing-places", "firm-and-clients", "firm-questions", "holidays", "kyc", "new-rules",
  "open-questions", "paragraphs", "regular-filings", "settings", "sources",
].map((n) => `${n}.ts`);
const IDS = [...ALL_ITEMS.map((i) => i.id), ...FIRM_QUESTIONS.map((q) => q.id)];
const codeFiles = [
  ...readdirSync(join(ROOT, LIB)).filter((f) => !DATA.includes(f)).map((f) => `${LIB}/${f}`),
  ...PAGES.flatMap((page) => readdirSync(join(ROOT, page)).map((f) => `${page}/${f}`)),
];

/* ── nobody types a due date or a limit into the code ── */

test("no due date, period, limit or item name is typed into page or engine code", () => {
  assert.ok(codeFiles.length > 8);
  const found = codeFiles.flatMap((f) => scanCode(readFileSync(join(ROOT, f), "utf8"), IDS).map((p) => `${f} ${p}`));
  assert.deepEqual(found, []);
  const engine = codeFiles.filter((f) => f.startsWith(LIB));
  assert.deepEqual(engine.flatMap((f) => otherNumbers(readFileSync(join(ROOT, f), "utf8")).map((p) => `${f} ${p}`)), []);
});

test("the check above catches what it should", () => {
  for (const bad of ["const LIMIT = 1000;", "return addMonths(d, 6);", "function f(days: number = 7) {"]) assert.equal(otherNumbers(bad).length, 1, bad);
  assert.deepEqual(otherNumbers('const y = Number(end.slice(0, 4)); // 7 days'), []);
  const caught = (line: string) => scanCode(line, IDS).length > 0;
  for (const bad of [
    'const due = "2027-05-30";',
    "<p>Due by 30 May 2027.</p>",
    "<p>File before April 1.</p>",
    "<p>Upload it within 7 working days.</p>",
    "<p>You have three months.</p>",
    "<p>Firms above Rs 1,000 crore</p>",
    "<p>Keep at least 10% in cash</p>",
    "const due = addCalendarDays(end, 15);",
    "const period = { amount: 30 };",
    'if (item.id === "monthly-report") return null;',
    'if (q.id === "aum-band") return null;',
  ]) assert.ok(caught(bad), bad);
  for (const fine of [
    "const next = addCalendarDays(date, 1);",
    "<div style={{ fontSize: 14, gap: 8 }}>",
    "/* a comment about 7 working days */",
    'if (item.period.kind === "after-event") return null;',
  ]) assert.ok(!caught(fine), fine);
  assert.deepEqual(typedIn("Section 12 of Form 166, Table 15 rows 3 and 4"), []);
});

/* ── later years ── */

/* worked out by hand from each source and a 2028 and a 2030 calendar */
const LATER: Record<string, Record<string, [string, string]>> = {
  "2028-04-01": {
    "monthly-report": ["2028-04-11", "March 2028"],
    "complaints-on-website": ["2028-04-07", "March 2028"],
    "aml-monthly-reports": ["2028-04-15", "March 2028"],
    "aml-other-reports": ["2028-04-15", "March 2028"],
    "offsite-inspection-data": ["2028-04-15", "quarter ending 31 March 2028"],
    "cyber-quarterly-report": ["2028-04-15", "quarter ending 31 March 2028"],
    "distributor-self-certification": ["2028-04-15", "FY 2027-28"],
    "governance-report": ["2028-04-30", "FY 2027-28"],
    "accessibility-annual": ["2028-04-30", "FY 2027-28"],
    "compliance-certificate": ["2028-05-30", "FY 2027-28"],
    "performance-confirmation": ["2028-05-30", "FY 2027-28"],
    "performance-audit-report": ["2028-05-30", "FY 2027-28"],
    "compliance-monitoring-module": ["2028-04-21", "FY 2027-28"],
    "fatca-form-166": ["2028-05-31", "calendar year 2027"],
    "cyber-vapt-start": ["2028-06-30", "FY 2028-29"],
    "net-worth-certificate": ["2028-09-30", "FY 2027-28"],
    "books-audit-certificate": ["2028-09-30", "FY 2027-28"],
    "disclosure-document-yearly": ["2028-09-30", "FY 2027-28"],
    "offshore-fund-report": ["2028-09-30", "FY 2027-28"],
    "aif-quarterly-report": ["2028-07-15", "quarter ending 30 June 2028"],
    "aif-annual-report": ["2028-04-30", "FY 2027-28"],
    "aif-test-report": ["2028-04-30", "FY 2027-28"],
    "aif-ppm-changes": ["2028-04-30", "FY 2027-28"],
    "aif-retained-money-report": ["2028-04-30", "FY 2027-28"],
    "aif-ppm-audit": ["2028-09-30", "FY 2027-28"],
    "aif-benchmark-september": ["2028-11-14", "half-year ending 30 September 2028"],
    "aif-benchmark-march": ["2028-10-31", "FY 2027-28"],
    "aif-annual-investor-report": ["2028-09-27", "FY 2027-28"],
    "aif-3-investor-report": ["2028-05-30", "quarter ending 31 March 2028"],
    "aif-complaints-data": ["2028-04-07", "quarter ending 31 March 2028"],
    "aif-tax-statement-department": ["2028-06-15", "FY 2027-28"],
    "aif-tax-statement-investors": ["2028-06-30", "FY 2027-28"],
  },
  "2030-04-01": {
    "monthly-report": ["2030-04-09", "March 2030"],
    "complaints-on-website": ["2030-04-07", "March 2030"],
    "aml-monthly-reports": ["2030-04-15", "March 2030"],
    "aml-other-reports": ["2030-04-15", "March 2030"],
    "offsite-inspection-data": ["2030-04-15", "quarter ending 31 March 2030"],
    "cyber-quarterly-report": ["2030-04-15", "quarter ending 31 March 2030"],
    "distributor-self-certification": ["2030-04-15", "FY 2029-30"],
    "governance-report": ["2030-04-30", "FY 2029-30"],
    "accessibility-annual": ["2030-04-30", "FY 2029-30"],
    "compliance-certificate": ["2030-05-30", "FY 2029-30"],
    "performance-confirmation": ["2030-05-30", "FY 2029-30"],
    "performance-audit-report": ["2030-05-30", "FY 2029-30"],
    "compliance-monitoring-module": ["2030-04-21", "FY 2029-30"],
    "fatca-form-166": ["2030-05-31", "calendar year 2029"],
    "cyber-vapt-start": ["2030-06-30", "FY 2030-31"],
    "net-worth-certificate": ["2030-09-30", "FY 2029-30"],
    "books-audit-certificate": ["2030-09-30", "FY 2029-30"],
    "disclosure-document-yearly": ["2030-09-30", "FY 2029-30"],
    "offshore-fund-report": ["2030-09-30", "FY 2029-30"],
    "aif-quarterly-report": ["2030-07-15", "quarter ending 30 June 2030"],
    "aif-annual-report": ["2030-04-30", "FY 2029-30"],
    "aif-test-report": ["2030-04-30", "FY 2029-30"],
    "aif-ppm-changes": ["2030-04-30", "FY 2029-30"],
    "aif-retained-money-report": ["2030-04-30", "FY 2029-30"],
    "aif-ppm-audit": ["2030-09-30", "FY 2029-30"],
    "aif-benchmark-september": ["2030-11-14", "half-year ending 30 September 2030"],
    "aif-benchmark-march": ["2030-10-31", "FY 2029-30"],
    "aif-annual-investor-report": ["2030-09-27", "FY 2029-30"],
    "aif-3-investor-report": ["2030-05-30", "quarter ending 31 March 2030"],
    "aif-complaints-data": ["2030-04-07", "quarter ending 31 March 2030"],
    "aif-tax-statement-department": ["2030-06-15", "FY 2029-30"],
    "aif-tax-statement-investors": ["2030-06-30", "FY 2029-30"],
  },
};

for (const [today, expected] of Object.entries(LATER)) {
  test(`on ${today} every regular filing still appears, for the right year`, () => {
    for (const [id, [due, covers]] of Object.entries(expected)) {
      const next = datesFor(ALL_ITEMS.find((i) => i.id === id)!, today, "2031-12-31", null)[0];
      assert.deepEqual([next?.due, next?.covers], [due, covers], id);
    }
    /* and no regular filing with a date is missing from the list above */
    const kinds = ["after-period-end", "day-of-next-month", "after-calendar-year", "after-financial-year", "fixed-date"];
    for (const i of ALL_ITEMS) {
      if (kinds.includes(i.period.kind) && i.type !== "Transition deadline") assert.ok(expected[i.id], `${i.id} has no expected date for ${today}`);
    }
  });
}

/* ── the data itself types each number once ── */

const NUMBERS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const TENS: Record<number, string> = { 15: "fifteen", 20: "twenty", 21: "twenty one", 24: "twenty four", 25: "twenty five", 30: "thirty", 36: "thirty six", 45: "forty five", 50: "fifty", 60: "sixty", 75: "seventy five", 90: "ninety", 0.5: "half", 2.5: "two and half", 300: "three hundred", 1000: "one thousand", 20000: "twenty thousand", 50000: "fifty thousand" };
/** Does this quote contain the number, in digits or in words? */
function says(quote: string, n: number): boolean {
  const q = quote.toLowerCase().replace(/[-–]/g, " ").replace("seventyfive", "seventy five").replace(/(\d),(?=\d{3})/g, "$1");
  const word = NUMBERS[n] ?? TENS[n];
  if (n === 3 && q.includes("first quarter")) return true; // three months
  if (n === 1 && /next (working|trading) day/.test(q)) return true;
  if (n === 12 && /(within|period of) one year/.test(q)) return true; // months
  return new RegExp(`(^|\\D)0?${String(n).replace(".", "\\.")}${Number.isInteger(n) ? "" : "0*"}(?!\\d)`).test(q) || (!!word && new RegExp(`\\b${word}\\b`).test(q));
}

/* This one is worked out from two facts, so no single quote holds it: a company's
   return is due on 31 October, and the report one month earlier, on 30 September. */
test("the offshore fund report's period follows from the return date and the month before it", () => {
  const [day, gap] = [FACTS["company-return-day"].value, FACTS["report-before-return"].value];
  assert.deepEqual([day, gap], [{ kind: "day", month: 10, day: 31 }, { kind: "period", amount: 1, unit: "months" }]);
  const p = RAW_ITEMS.find((i) => i.id === "offshore-fund-report")!.period;
  assert.ok("amount" in p && "every" in p && p.every === "financial year" && p.unit === "months");
  if (day.kind !== "day" || gap.kind !== "period" || !("amount" in p)) return assert.fail("wrong kind");
  assert.equal(p.amount, day.month - gap.amount - 3); // a financial year ends in month 3
});

test("every period, date and limit stands in the quote beside it", () => {
  const wrong: string[] = [];
  for (const i of RAW_ITEMS) {
    if (i.id === "offshore-fund-report") continue; // checked just above
    const p = i.period;
    const n = "amount" in p ? p.amount : "day" in p ? p.day : null;
    if (n !== null && !i.sources.some((s) => says(s.quote ?? "", n))) wrong.push(`${i.id}: ${n}`);
  }
  for (const [id, f] of Object.entries(FACTS) as [string, Fact][]) {
    const v = f.value;
    const n =
      v.kind === "date" ? Number(v.date.slice(8)) : v.kind === "day" ? v.day : v.kind === "period" ? v.amount
      : v.kind === "percent" ? v.percent : v.kind === "count" ? v.count
      : v.kind === "money" ? (v.rupees >= 10_000_000 ? v.rupees / 10_000_000 : v.rupees >= 100_000 ? v.rupees / 100_000 : v.rupees) : null;
    const inFull = v.kind === "money" && says(f.source.quote, v.rupees); // "₹ 100000"
    if (n !== null && !inFull && !says(f.source.quote, n)) wrong.push(`${id}: ${n}`);
    if (v.kind === "date" && !f.source.quote.includes(v.date.slice(0, 4))) wrong.push(`${id}: year`);
  }
  assert.deepEqual(wrong, []);
});

/** Every text in a piece of data, apart from a source's own words and names. */
function texts(data: unknown, key = ""): string[] {
  if (["id", "quote", "paragraph", "href", "doc", "number", "date", "link"].includes(key)) return [];
  if (typeof data === "string") return [data];
  if (Array.isArray(data)) return data.flatMap((x) => texts(x, key));
  if (data && typeof data === "object") return Object.entries(data).flatMap(([k, v]) => texts(v, k));
  return [];
}

test("texts in the data take their numbers from the data, never typed again", () => {
  const typed = [...RAW_ITEMS.flatMap((i) => texts({ ...i, period: undefined, otherReading: i.otherReading?.basis }).map((t) => [i.id, t])), ...texts(RAW_FIRM_QUESTIONS).map((t) => ["firm question", t]), ...texts([RAW_OPEN_QUESTIONS, RAW_ANSWERED_QUESTIONS]).map((t) => ["question", t])];
  const found = typed.flatMap(([id, t]) => typedIn(t.replace(/\{[^}]*\}/g, "")).map((p) => `${id}: ${p}`));
  assert.deepEqual(found, []);
});

test("notes on documents do not retype a date that the data already has", () => {
  const known = new Set([
    ...Object.values(SOURCES).flatMap((s) => [s.issuedOn, s.effectiveFrom]),
    ...(Object.values(FACTS) as Fact[]).map((f) => (f.value.kind === "date" ? f.value.date : null)),
    ...DOCUMENTS.map((d) => d.date),
  ]);
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  for (const d of RAW_DOCUMENTS) {
    for (const [, day, month, year] of [d.note, d.reason, d.pending].join(" ").matchAll(/\b(\d{1,2}) ([A-Z][a-z]{2})[a-z]* (20\d\d)\b/g)) {
      const iso = `${year}-${String(months.indexOf(month.toLowerCase()) + 1).padStart(2, "0")}-${day.padStart(2, "0")}`;
      assert.ok(!known.has(iso), `${d.id}: ${day} ${month} ${year}`);
    }
  }
});

test("no braces are left on the page, and every rule has a start date", () => {
  for (const i of ALL_ITEMS) {
    assert.doesNotMatch(JSON.stringify({ ...i, lastTime: "" }), /\{[a-z][^"{}]*\}/, i.id);
    assert.ok(i.startsOn ?? sourceStart(i) ?? i.forceNote, i.id);
  }
  assert.doesNotMatch(JSON.stringify([FIRM_QUESTIONS, OPEN_QUESTIONS, ANSWERED_QUESTIONS, DOCUMENTS, GAPS]), /\{[a-z][^"{}]*\}/);
  assert.equal(lastTimeText(ALL_ITEMS.find((i) => i.id === "fatca-form-166")!, "2026-12-23", null),
    "If you are one, check that the report for calendar year 2025 was sent. It was due by 31 May 2026.");
  assert.equal(lastTimeText(ALL_ITEMS.find((i) => i.id === "cyber-vapt-start")!, "2026-12-23", null),
    "The FY 2026-27 test should have started by 30 June 2026. If it did not, raise it now.");
});

test("a source that says only 'days' is never quoted as saying calendar days", () => {
  let plain = 0;
  for (const i of ALL_ITEMS) {
    const p = i.period;
    if (!("unit" in p) || p.unit !== "calendar days") continue;
    const stated = i.sources.some((s) => /calendar\]? ?(days)?/i.test(s.quote ?? ""));
    const marked = "plainDays" in p && p.plainDays === true;
    assert.equal(marked, !stated, i.id);
    if (!marked) continue;
    plain++;
    assert.doesNotMatch(JSON.stringify([i.title, i.duty, i.steps, withinText(i)]), /calendar days/, i.id);
    assert.match(plainDaysText(i) ?? "", /says only "days"/, i.id);
  }
  assert.ok(plain >= 6);
});
