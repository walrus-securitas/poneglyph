/* The paragraph register and the document list. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidDate } from "@/lib/compliance-calendar/dates";
import { DOC_GROUPS, countDocuments, DOCUMENTS, needsReading } from "@/lib/compliance-calendar/documents";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { OPEN_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import { checkMarks, countMarks, expand, REGISTER } from "@/lib/compliance-calendar/paragraphs";
import { SOURCES, type SourceId } from "@/lib/compliance-calendar/sources";

const items = new Map(ALL_ITEMS.map((i) => [i.id, i]));

/* ── every paragraph has a mark ── */

test("ranges are written out in full", () => {
  assert.deepEqual(expand("1-3, 3.1, 3.4.1-3.4.2, Cover 1-2, 74(i), 16A"), [
    "1", "2", "3", "3.1", "3.4.1", "3.4.2", "Cover 1", "Cover 2", "74(i)", "16A",
  ]);
  assert.throws(() => expand("5-3"), RangeError);
});

test("the check finds a missing, a repeated and an unknown paragraph", () => {
  const mark = (paras: string) => ({ paras, mark: "Not a duty" as const, reason: "test" });
  assert.deepEqual(checkMarks("1-4", [mark("1-2"), mark("2"), mark("9")]), { missing: ["3", "4"], repeated: ["2"], unknown: ["9"] });
  assert.deepEqual(checkMarks("1-4", [mark("1-4")]), { missing: [], repeated: [], unknown: [] });
});

test("every paragraph of every document in the register has exactly one mark", () => {
  assert.ok(REGISTER.length > 0);
  for (const r of REGISTER) assert.deepEqual(checkMarks(r.outline, r.marks), { missing: [], repeated: [], unknown: [] }, r.doc);
});

test("a duty links to a calendar item that cites the document; anything else gives a reason", () => {
  for (const r of REGISTER) {
    for (const m of r.marks) {
      const where = `${r.doc} ${m.paras}`;
      if (m.mark === "Not a duty") {
        assert.ok(m.reason?.trim(), `${where}: no reason`);
        assert.ok(!m.items?.length, `${where}: not a duty, but linked`);
        continue;
      }
      assert.ok(m.items?.length, `${where}: a duty with no calendar item`);
      for (const id of m.items!) {
        const i = items.get(id);
        assert.ok(i, `${where}: no item ${id}`);
        assert.ok(i.sources.some((s) => s.doc === r.doc), `${where}: ${id} does not cite it`);
        if (m.mark === "Event-based duty") assert.equal(i.period.kind, "after-event", `${where}: ${id}`);
        if (m.mark === "Duty with deadline") {
          assert.ok(!["after-event", "ongoing", "not-known", "repeats"].includes(i.period.kind), `${where}: ${id}`);
        }
        if (m.mark === "Needs officer decision") assert.ok(i.openQuestions?.length, `${where}: ${id}`);
      }
    }
  }
});

test("exclusions are recorded: mutual funds, brokers and foreign portfolio investors", () => {
  const excluded = (doc: SourceId, para: string) =>
    REGISTER.find((r) => r.doc === doc)!.marks.find((m) => expand(m.paras).includes(para))!.excludes;
  assert.match(excluded("KYC-NOV25-2026", "3.4.2.1") ?? "", /mutual funds/i);
  assert.match(excluded("KYC-MC-2023", "57") ?? "", /brokers/i);
  assert.match(excluded("KYC-NOV4-2026", "6") ?? "", /foreign portfolio investors/i);
  assert.match(excluded("PML-RULES", "3(1)(F)") ?? "", /property/i);
  assert.match(excluded("PML-RULES", "9(5)") ?? "", /banks/i);
});

test("the number of paragraphs checked is counted from the marks", () => {
  const all = countMarks();
  assert.equal(all.total, REGISTER.reduce((n, r) => n + expand(r.outline).length, 0));
  assert.equal(Object.values(all.byMark).reduce((a, b) => a + b, 0), all.total);
});

/* ── sources ── */

test("every item quotes the source for every paragraph it cites", () => {
  for (const i of ALL_ITEMS) {
    for (const s of i.sources) assert.ok((s.quote ?? "").length >= 20, `${i.id}: ${s.doc} ${s.paragraph}`);
  }
});

test("a manual or a KYC agency's own page can say how to file, never create a duty", () => {
  const how = (doc: SourceId) => !!SOURCES[doc].howOnly;
  for (const i of ALL_ITEMS) for (const s of i.sources) assert.ok(!how(s.doc), `${i.id} cites ${s.doc}`);
  for (const r of REGISTER) assert.ok(!how(r.doc), r.doc);
  for (const s of Object.values(SOURCES)) if (s.readFrom === "KRA's own site") assert.ok(s.howOnly, s.id);
  assert.ok(SOURCES["FIU-MANUAL"].howOnly);
  const used = ALL_ITEMS.flatMap((i) => i.filing ?? []).filter((f) => f.kind === "named" && how(f.source.doc));
  assert.ok(used.length > 0);
});

/* ── the document list ── */

test("documents are listed once, with real dates and allowed sites only", () => {
  const allowed = /^https:\/\/(www\.)?(sebi\.gov\.in|apmiindia\.org|fiuindia\.gov\.in|incometaxindia\.gov\.in|incometax\.gov\.in|report\.insight\.gov\.in|indiacode\.nic\.in|egazette\.gov\.in|cert-in\.org\.in|camskra\.com|kra\.ndml\.in|mha\.gov\.in|ckycindia\.in|ifsca\.gov\.in)\//;
  assert.equal(new Set(DOCUMENTS.map((d) => d.id)).size, DOCUMENTS.length);
  assert.equal(new Set(DOCUMENTS.map((d) => d.link)).size, DOCUMENTS.length);
  for (const d of DOCUMENTS) {
    /* the exchanges are allowed for their holiday lists only */
    assert.match(d.link, DOC_GROUPS[d.group].includes("only for holidays") ? /^https:\/\/(nsearchives\.nseindia|www\.bseindia)\.com\// : allowed, d.id);
    if (d.date) assert.ok(isValidDate(d.date), d.id);
  }
});

test("every source the calendar uses is in the document list, once, with the same number", () => {
  for (const id of Object.keys(SOURCES) as SourceId[]) {
    const hits = DOCUMENTS.filter((d) => d.source === id);
    assert.equal(hits.length, 1, id);
    assert.deepEqual([hits[0].number, hits[0].link], [SOURCES[id].reference, SOURCES[id].link], id);
  }
});

test("an unread document has no verdict, and a verdict always has its reason", () => {
  for (const d of DOCUMENTS) {
    if (d.read === "Not yet read") assert.equal(d.verdict, null, d.id);
    if (d.read === "Could not open") assert.equal(d.verdict, "Could not open", d.id);
    if (d.verdict === "Could not open" || d.verdict === "No PMS duties") assert.ok(d.reason?.trim(), d.id);
    if (d.read === "In full" && needsReading(d)) assert.ok(d.verdict, `${d.id}: read, but no verdict`);
    if (d.verdict === "Has PMS duties") {
      const cited = d.source && ALL_ITEMS.some((i) => i.sources.some((s) => s.doc === d.source));
      assert.ok(cited || d.pending, `${d.id}: has duties, but none in the calendar and no note saying so`);
    }
  }
});

test("a document checked paragraph by paragraph was read in full", () => {
  for (const r of REGISTER) {
    const d = DOCUMENTS.find((x) => x.source === r.doc);
    /* a rule book of about 1,800 pages: only the rules for PMS firms are marked, and its note names them */
    if (r.doc === "IT-RULES-2026") assert.match(`${d?.read}: ${d?.note}`, /^In part: .*rules 145, 159, 237 to 240 and 274/);
    else assert.equal(d?.read, "In full", r.doc);
  }
});

test("the warning at the top counts unread documents from the list", () => {
  const n = DOCUMENTS.filter((d) => ["In force", "Starts later", "Changed", "Needs officer decision"].includes(d.status) && d.read === "Not yet read").length;
  assert.equal(countDocuments().unread, n);
});

test("the money-laundering circular and rules are marked paragraph by paragraph", () => {
  const marks = (doc: SourceId, para: string) => REGISTER.find((r) => r.doc === doc)!.marks.find((m) => expand(m.paras).includes(para))!;
  assert.deepEqual([marks("AML-MC-2024", "74(i)").mark, marks("AML-MC-2024", "74(iii)").mark, marks("PML-RULES", "8(1)").mark], Array(3).fill("Duty with deadline"));
  assert.deepEqual(marks("AML-MC-2024", "74(ii)").items, ["aml-suspicious-report"]);
  /* every numbered paragraph of the circular, 1 to 83 */
  const outline = expand(REGISTER.find((r) => r.doc === "AML-MC-2024")!.outline);
  for (let n = 1; n <= 83; n++) assert.ok(outline.some((p) => p === String(n) || p.startsWith(`${n}(`)), `paragraph ${n}`);
});

test("new questions for the officer are linked from KYC items", () => {
  const linked = new Set(ALL_ITEMS.filter((i) => i.id.startsWith("kyc-")).flatMap((i) => i.openQuestions ?? []));
  for (const n of [5, 46]) assert.ok(linked.has(n) && OPEN_QUESTIONS.some((q) => q.number === n), `question ${n}`);
});
