/* Mistakes found in the final check of 25 December 2026.
   Expected answers were read in the official documents named in each test. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { unknownDone } from "@/app/compliance-calendar/done";
import { watchClock } from "@/app/compliance-calendar/today";
import { AIF_FACTS } from "@/lib/compliance-calendar/aif-facts";
import { DOCUMENTS, GAPS } from "@/lib/compliance-calendar/documents";
import { alsoFor, applies, inUse, questionsFor, type FirmAnswers } from "@/lib/compliance-calendar/engine";
import { FACTS } from "@/lib/compliance-calendar/facts";
import { FIRM_QUESTIONS } from "@/lib/compliance-calendar/firm-questions";
import { EXCHANGE_DAYS } from "@/lib/compliance-calendar/holidays";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import type { CalendarItem } from "@/lib/compliance-calendar/types";
import { OPEN_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import { buildBrief } from "@/lib/compliance-calendar/brief";
import { buildView } from "@/lib/compliance-calendar/view";

const item = (id: string) => ALL_ITEMS.find((i) => i.id === id)!;

/* CAMS KRA's notice of 10 December 2026 is the only paper with this date. The
   registry's notice of 22 December gives no date to finish by. */
test("new central registry: the page says that its date is one KRA's request, not a legal deadline", () => {
  assert.match(item("kyc-new-registry").notes!.join(" "), /20 December 2026 is a request of CAMS KRA .* 10 December 2026\. It is not a legal deadline: SEBI and the registry give no last day\./);
});

/* Circular of 30 April 2025, 2.7, Table 4: "Rs. 3000 Crores and below", "More
   than Rs. 3000 Crores and less than Rs. 10,000 Crores". */
test("AIF cyber category: exactly Rs 3,000 crore is self-certification, exactly Rs 10,000 crore is mid-size", () => {
  assert.match(item("aif-cyber-category").duty, /Rs 3,000 crore or less: self-certification\. More than that, but less than Rs 10,000 crore: small-size\. Rs 10,000 crore or more: mid-size\./);
  assert.equal(AIF_FACTS["aif-cyber-self"].source.paragraph, "2.7, Table 4");
});

test("the government order of 30 January 2023 is named in paragraph 56 of the money-laundering circular", () => {
  assert.equal(FACTS["weapons-order-first"].source.paragraph, "56");
});

/* SEBI's answers on SCORES, Section II, question 2: "an entity has to take
   SCORES authentication separately for each category of intermediary
   registration granted to them by SEBI". */
test("SCORES: one login for each registration, so two for a firm with a PMS and an AIF", () => {
  const i = item("scores-ready");
  assert.match(i.notes!.join(" "), /29 October 2024/);
  assert.match(i.notes!.join(" "), /separate SCORES login for each registration/);
  assert.ok(i.alsoFor, "also for AIFs");
  assert.equal(DOCUMENTS.find((d) => d.id === "sebi-scores-faq")?.read, "In full");
});

test("the three AIF amendments of 2026 are in the document list, and were read", () => {
  for (const [id, day] of [["sebi-100989", "2026-04-18"], ["sebi-102873", "2026-07-14"], ["sebi-105331", "2026-10-15"]]) {
    const d = DOCUMENTS.find((x) => x.id === id);
    assert.ok(d, id);
    assert.deepEqual([d.date, d.group, d.status, d.read, d.changes?.[0].doc], [day, 15, "In force", "In full", "sebi-105374"]);
  }
  assert.match(GAPS.find((g) => g.about === "AIF rules")!.note, /older amendments, up to 2025, were not opened one by one/);
});

/* The circular counts its own 30 days: "i.e. December 24, 2026". */
test("the KRAs' procedure: the page says that it is due now", () => {
  assert.match(GAPS.find((g) => g.about.startsWith("The KRAs' procedure"))!.note, /That time is over/);
});

/* ── which firm sees which duties ── */

const KINDS = ["aif-1", "aif-2", "aif-3", "aif-angel"] as const;
const shownTo = (answers: FirmAnswers) => inUse(ALL_ITEMS, answers).filter((i) => applies(i, answers));
const forAif = (i: CalendarItem) => i.appliesTo.decidedBy?.question === "runs-aif";
const ids = (l: readonly CalendarItem[]) => l.map((i) => i.id).sort();

test("AIF only: its own duties and the shared ones, and no duty that binds only a PMS", () => {
  for (const kind of KINDS) {
    const only = shownTo({ "runs-pms": "no", "runs-aif": kind });
    assert.deepEqual(only.filter((i) => !forAif(i) && !i.alsoFor).map((i) => i.id), [], kind);
    assert.deepEqual(ids(only.filter((i) => !forAif(i))), ids(ALL_ITEMS.filter((i) => i.alsoFor)), kind);
    assert.deepEqual(ids(only.filter(forAif)), ids(ALL_ITEMS.filter((i) => forAif(i) && i.appliesTo.decidedBy!.appliesWhen.includes(kind))), kind);
  }
});

test("both together: the PMS duties and the AIF duties, each once", () => {
  const pms = shownTo({});
  assert.equal(pms.filter(forAif).length, 0);
  for (const kind of KINDS) {
    const both = shownTo({ "runs-aif": kind });
    const only = shownTo({ "runs-pms": "no", "runs-aif": kind });
    assert.equal(new Set(both).size, both.length, kind);
    assert.equal(new Set(both.map((i) => i.title)).size, both.length, kind);
    assert.deepEqual(ids(both), [...new Set(ids([...pms, ...only]))].sort(), kind);
  }
});

test("a firm without a PMS is not told that a duty 'also' binds its AIF, and gets no PMS questions", () => {
  const i = item("scores-ready");
  assert.match(alsoFor(i, { "runs-aif": "aif-1" })!.text, /^Also binds your AIF/);
  assert.match(alsoFor(i, { "runs-pms": "no", "runs-aif": "aif-1" })!.text, /^Binds your AIF/);
  assert.equal(alsoFor(i, {}), null);
  const asked = questionsFor(FIRM_QUESTIONS, ALL_ITEMS, { "runs-pms": "no", "runs-aif": "aif-1" }).map((q) => q.id);
  assert.deepEqual(asked.filter((q) => ["advisory-only", "co-investment-only", "wants-prim", "related-parties"].includes(q)), []);
  assert.ok(asked.includes("aum-band"), "the cyber category");
  assert.equal(questionsFor(FIRM_QUESTIONS, ALL_ITEMS, {}).length, FIRM_QUESTIONS.length);
});

test("neither a PMS nor an AIF: nothing is shown", () => {
  assert.equal(buildView(ALL_ITEMS, { "runs-pms": "no" }, "2026-12-25", EXCHANGE_DAYS).counts.total, 0);
});

test("an open page looks at the clock again: every half minute, and when the user comes back to it", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const [win, doc] = [new EventTarget(), new EventTarget()];
  Object.assign(globalThis, { window: win, document: doc });
  t.after(() => { for (const k of ["window", "document"]) Reflect.deleteProperty(globalThis, k); });
  let looks = 0;
  const stop = watchClock(() => { looks++; });
  t.mock.timers.tick(60_000);
  assert.equal(looks, 2);
  win.dispatchEvent(new Event("focus"));
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(looks, 4);
  stop();
  t.mock.timers.tick(60_000);
  win.dispatchEvent(new Event("focus"));
  assert.equal(looks, 4);
});

test("no AIF duty or question takes it for granted that the firm also runs a PMS", () => {
  const only = { "runs-pms": "no", "runs-aif": "not-sure" } as const;
  for (const i of inUse(ALL_ITEMS, only).filter(forAif)) {
    for (const s of [i.duty, ...i.steps.map((x) => x.action)].join(" ").match(/[^.]*\byour PMS\b[^.]*/g) ?? []) assert.match(s, /\bif\b/i, `${i.id}: ${s}`);
  }
  assert.match(OPEN_QUESTIONS.find((q) => q.number === 56)!.question, /^If your firm runs a PMS/);
  for (const i of inUse(ALL_ITEMS, only)) assert.doesNotMatch(alsoFor(i, only)?.text ?? "", /\balso binds?\b/i, i.id);
});

test("while the helper does not answer, the calendar and the brief say that done duties are not left out", () => {
  assert.match(unknownDone({ ready: false, error: "The helper does not answer." }, "http://127.0.0.1:1")!, /not left out below\. The helper does not answer\./);
  assert.match(unknownDone({ ready: false, error: null }, "http://127.0.0.1:1")!, /Asking the helper/);
  assert.equal(unknownDone({ ready: true, error: null }, "http://127.0.0.1:1"), null);
  assert.equal(unknownDone({ ready: false, error: null }, null), null, "the built website has no helper to ask");
  for (const f of ["app/compliance-calendar/Calendar.tsx", "app/compliance-brief/Brief.tsx"]) {
    assert.match(readFileSync(join(process.env.CALENDAR_ROOT!, f), "utf8"), /unknownDone\(done\)/, f);
  }
});

/* SEBI's press release PR No. 85/2026 of 22 December 2026, part C */
test("the change of investor consent that SEBI's board agreed to is shown to AIFs as announced, without a date", () => {
  const i = item("aif-consent-coming");
  assert.deepEqual([i.status, i.startsOn, i.period.kind, i.steps.length], ["Waiting for SEBI details", null, "not-known", 0]);
  assert.match(i.duty, /75% of investors by value, not two-thirds/);
  for (const kind of KINDS) {
    const only = { "runs-pms": "no", "runs-aif": kind } as const;
    assert.ok(buildView(ALL_ITEMS, only, "2026-12-25", EXCHANGE_DAYS).waiting.some((w) => w.item === i), kind);
    assert.ok(buildBrief(ALL_ITEMS, only, "2026-12-25", EXCHANGE_DAYS).waiting.some((w) => w.includes("investor consent")), kind);
  }
  assert.ok(!buildView(ALL_ITEMS, {}, "2026-12-25", EXCHANGE_DAYS).waiting.some((w) => w.item === i), "PMS only");
  /* the rules of today stay as they are until the Regulations change */
  assert.match(item("aif-strategy-change").duty, /two-thirds/);
  assert.equal(DOCUMENTS.filter((d) => d.read === "Not yet read").length, 0);
});

test("two quotes from one paragraph are two lines on the page, with a key each", () => {
  const root = process.env.CALENDAR_ROOT!;
  for (const dir of ["app/compliance-calendar", "app/compliance-brief", "app/rule-lab", "app/new-rules", "app/documents-covered"]) {
    for (const f of readdirSync(join(root, dir))) assert.doesNotMatch(readFileSync(join(root, dir, f), "utf8"), /key=\{[^}]*\.paragraph\}/, `${dir}/${f}`);
  }
});

test("the smallest investment in a social impact fund for non-profits is named with its amount", () => {
  const notes = item("aif-investor-minimum").notes ?? [];
  assert.ok(notes.some((n) => /social stock exchange, it is Rs 1,000 for an individual/.test(n)), notes.join(" / "));
});
