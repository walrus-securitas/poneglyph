/* "Documents covered": what each document replaces or changes, which duties
   rest on it, and totals that are counted. The paragraph numbers were read in
   the documents themselves on 24 December 2026. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DocumentsCovered } from "@/app/documents-covered/DocumentsCovered";
import { changedBy, countDocuments, DOC_GROUPS, DOCUMENTS, dutiesOf, needsReading, totals, type DocRecord } from "@/lib/compliance-calendar/documents";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { LAST_CHECKED, SOURCES } from "@/lib/compliance-calendar/sources";

const doc = (id: string): DocRecord => {
  const d = DOCUMENTS.find((x) => x.id === id);
  assert.ok(d, `no document ${id}`);
  return d;
};
const replacedBy = (id: string) => changedBy(id).filter((c) => c.does === "Replaces").map((c) => [c.by.id, c.where]);

test("every replaced document names what replaced it, with the paragraph, and was compared with it", () => {
  const replaced = DOCUMENTS.filter((d) => d.status === "Replaced");
  assert.ok(replaced.length >= 18);
  for (const d of replaced) {
    const by = replacedBy(d.id);
    assert.ok(by.length > 0, `${d.id}: replaced by what?`);
    for (const [, where] of by) assert.ok(where.trim(), `${d.id}: which paragraph?`);
    assert.ok(["In full", "Compared"].includes(d.read), `${d.id}: ${d.read}`);
    assert.ok(d.left?.trim(), `${d.id}: does any part still apply?`);
    assert.equal(dutiesOf(d).length, 0, `${d.id}: a duty still rests on it`);
  }
});

test("examples, worked out by hand from the documents", () => {
  /* the cyber framework's own list of what it replaces, Table 1: row 6 is for portfolio managers */
  assert.deepEqual(replacedBy("sebi-69521"), [["sebi-85964", "Table 1, row 6"]]);
  assert.deepEqual(replacedBy("sebi-68334"), [["sebi-85964", "Table 1, row 7"]]);
  /* Master Circular, para B: "supersedes the Master Circular for Portfolio Managers dated June 07, 2024" */
  assert.deepEqual(replacedBy("sebi-84026"), [["sebi-95347", "B"]]);
  assert.deepEqual(replacedBy("sebi-69155"), [["sebi-84026", "B"]]);
  /* circular of 4 November 2026, 8.3 */
  assert.deepEqual(replacedBy("sebi-98284"), [["sebi-105603", "8.3"]]);
  /* 2026 Regulations, 46(1): the 2020 Regulations end, but not before 1 April 2027 */
  assert.deepEqual(replacedBy("sebi-96560"), [["sebi-105159", "46(1)"]]);
  assert.equal(doc("sebi-96560").status, "In force");
  assert.ok(changedBy("sebi-77945").some((c) => c.by.id === "sebi-105839" && c.does === "Changes"));
  assert.deepEqual(changedBy("apmi-126").map((c) => c.by.source), ["TRANSFER-NOTE-2"]);
});

test("a link between two documents points at a document in the list, never at itself, and later at earlier", () => {
  for (const d of DOCUMENTS) {
    for (const c of d.changes ?? []) {
      const old = doc(c.doc);
      assert.notEqual(c.doc, d.id);
      assert.ok(c.where.trim(), `${d.id} -> ${c.doc}`);
      if (d.date && old.date) assert.ok((d.updated ?? d.date) >= old.date, `${d.id} is older than ${c.doc}`);
    }
  }
});

test("the duties of a document are found from the calendar, not typed", () => {
  const regs = doc("sebi-105159");
  assert.deepEqual(dutiesOf(regs).map((i) => i.id), ALL_ITEMS.filter((i) => i.sources.some((s) => s.doc === "REG-2026")).map((i) => i.id));
  assert.ok(dutiesOf(regs).length > 20);
  assert.deepEqual(dutiesOf(doc("sebi-84026")), []);
});

test("the documents found in this check are in the list, with what we read", () => {
  const read = (source: string) => DOCUMENTS.find((d) => d.source === source)?.read;
  for (const s of ["TRANSFER-NOTE-2", "SO-4697", "CKYCRR-DEC-2026", "CKYCRR-OCT-2026", "UAPA-ORDER-2021", "UAPA-MAR-2023", "APMI-INFRA", "APMI-BENCH-SOP", "SEBI-MAIL-2023", "FIU-MANUAL", "CAMS-UBO-2026"]) assert.equal(read(s), "In full", s);
  /* only the parts for PMS firms were read of a book of about 1,800 pages, and the note is still blocked */
  assert.deepEqual(DOCUMENTS.filter((d) => needsReading(d) && d.read !== "In full").map((d) => d.source ?? d.id).sort(), ["IT-ACT-2025", "IT-RULES-2026"]);
  assert.equal(doc("gov-fatca-note").read, "In part");
  assert.equal(countDocuments().couldNotOpen, 0);
});

test("the totals are counted and add up", () => {
  const t = totals();
  assert.equal(t.all, DOCUMENTS.length);
  assert.equal(t.read.reduce((n, r) => n + r.count, 0), t.all);
  assert.equal(t.status.reduce((n, r) => n + r.count, 0), t.all);
  assert.equal(t.groups.reduce((n, r) => n + r.count, 0), t.all);
  const fewer = totals(DOCUMENTS.slice(1));
  assert.equal(fewer.all, t.all - 1);
});

const text = () => renderToStaticMarkup(createElement(DocumentsCovered)).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/\s+/g, " ");

test("the page shows every document, each group's count, the links between documents and the draft notice", () => {
  const page = text();
  for (const d of DOCUMENTS) assert.ok(page.includes(d.title.replace(/\s+/g, " ")), d.id);
  for (const [n, title] of Object.entries(DOC_GROUPS)) assert.ok(page.includes(`${title} ${DOCUMENTS.filter((d) => d.group === Number(n)).length}`), title);
  assert.ok(page.includes("Draft. Not legal advice. Needs compliance officer review before use."));
  assert.match(page, /Replaced by: Cybersecurity and Cyber Resilience Framework[^.]*\(Table 1, row 6\)/);
  assert.ok(page.includes(`${DOCUMENTS.length} documents found`));
  assert.doesNotMatch(page, /fully verified|guaranteed|\bcompliant\b/i);
});

test("links carry the date, because several documents share a title, and a later start is said in words", () => {
  const page = text();
  assert.ok(page.includes("Replaced by: Master Circular for Portfolio Managers, 16 July 2025 (B)"));
  assert.ok(page.includes("Replaces: Master Circular for Portfolio Managers, 7 June 2024 (B)"));
  /* the 2020 Regulations stay in force until 31 March 2027 */
  assert.match(page, /Will be replaced by: SEBI \(Portfolio Managers\) Regulations, 2026[^.]*, 7 October 2026 \(46\(1\)\)/);
  assert.doesNotMatch(page, /Replaced by: SEBI \(Portfolio Managers\) Regulations, 2026/);
});

test("a document 'starts later' only if its start date is after the day of the check", () => {
  for (const d of DOCUMENTS) {
    const start = d.source ? SOURCES[d.source].effectiveFrom : null;
    if (d.status === "Starts later") assert.ok(start && start > LAST_CHECKED, `${d.id}: ${start}`);
    else if (start && d.status !== "Guidance") assert.ok(start <= LAST_CHECKED, `${d.id} starts on ${start}`);
  }
});

test("SEBI's advisories and the requests on APMI's public page are on the list", () => {
  const status = (id: string) => DOCUMENTS.find((d) => d.id === id)?.status;
  /* SEBI's advisory list has three entries: 106308, 91862 (our sebi-pr-8-2025) and 88284 */
  for (const id of ["sebi-106308", "sebi-88284"]) assert.equal(status(id), "In force", id);
  assert.equal(status("sebi-pr-8-2025"), "Guidance");
  assert.equal(status("apmi-dist-criteria"), "In force");
  assert.equal(status("sebi-kyc-faq"), "Guidance");
  /* both asked for an answer by a day in June or August 2026 */
  for (const id of ["apmi-soc-2026", "apmi-apps-2026"]) assert.equal(status(id), "Date passed", id);
});
