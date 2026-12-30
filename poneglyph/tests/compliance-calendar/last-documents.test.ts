/* The last documents of Phase 1B: the money-laundering Act, the offsite data
   guides, and the marks for the disclosure, advertisement and accessibility
   circulars. Expected answers were worked out by hand from the documents. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { countDocuments, DOCUMENTS, missingText, needsReading } from "@/lib/compliance-calendar/documents";
import { FACTS } from "@/lib/compliance-calendar/facts";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { OPEN_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import { expand, REGISTER } from "@/lib/compliance-calendar/paragraphs";
import { SOURCES, type SourceId } from "@/lib/compliance-calendar/sources";

const item = (id: string) => {
  const found = ALL_ITEMS.find((i) => i.id === id);
  assert.ok(found, `no item ${id}`);
  return found;
};
const cites = (id: string, doc: SourceId) => item(id).sources.filter((s) => s.doc === doc);
const mark = (doc: SourceId, para: string) => {
  const found = REGISTER.find((r) => r.doc === doc)?.marks.find((m) => expand(m.paras).includes(para));
  assert.ok(found, `${doc} ${para} has no mark`);
  return found;
};

test("offsite data: the page names SEBI's portal, the order of the files and the nil box", () => {
  const f = item("offsite-inspection-data").filing!;
  assert.ok(f.every((x) => x.kind === "named"));
  const first = f[0];
  assert.ok(first.kind === "named");
  assert.equal(first.source.doc, "ODS-XML-6");
  assert.equal(first.link?.href, "https://siportal.sebi.gov.in");
  const order = ["PM master", "pool account", "client master", "client folio master"].map((w) => first.text.indexOf(w));
  assert.ok(order.every((n, i) => n > (i ? order[i - 1] : -1)), `${order}`);
  assert.match(first.text, /'Nil Report'/);
  /* the guides explain a duty that SEBI's Master Circular creates */
  for (const d of ["ODS-XML-6", "ODS-HELP-2024", "ODS-CLARIFY"] as SourceId[]) assert.ok(SOURCES[d].howOnly, d);
  assert.deepEqual([...new Set(item("offsite-inspection-data").sources.map((s) => s.doc))], ["MC-2025"]);
});

test("an advice-only firm ticks the nil box: the newer guide rejects empty files", () => {
  const advice = item("offsite-inspection-data").filing!.find((x) => x.kind === "named" && /only give advice/.test(x.text));
  assert.ok(advice && advice.kind === "named");
  assert.match(advice.text, /five files/);
  assert.match(advice.text, /tick 'Nil Report'/);
});

test("requests and freezing orders under the money-laundering Act have their own entry", () => {
  const i = item("aml-authority-orders");
  assert.equal(i.period.kind, "ongoing");
  assert.equal(i.status, "Checked against official text");
  const said = i.sources.map((s) => `${s.paragraph}: ${s.quote}`).join(" ");
  assert.match(said, /12A.*within such time and in such manner as he may specify/);
  assert.match(said, /17\(1A\).*shall not be transferred or otherwise dealt with/);
  assert.match(said, /50\(3\)|50\(2\)/);
  /* section 26(3): forty-five days */
  assert.deepEqual(FACTS["aml-appeal"].value, { kind: "period", amount: 45, unit: "days" });
  assert.ok(i.notes!.some((n) => /appeal/.test(n) && /45 days/.test(n)));
  /* it was only a note on another entry before: say it once */
  assert.ok(!item("aml-records").notes!.some((n) => /12A\(2\)/.test(n)));
});

test("rules that stand in both the Act and SEBI's circulars are joined, not repeated", () => {
  for (const id of ["kyc-checks", "kyc-online", "kyc-records", "aml-records", "aml-monthly-reports", "aml-client-checks"]) {
    assert.equal(cites(id, "PMLA").length > 0, true, id);
    assert.ok(new Set(item(id).sources.map((s) => s.doc)).size > 1, id);
  }
});

test("extra checks for large transactions: the missing amounts are a question for the officer", () => {
  const asked = OPEN_QUESTIONS.filter((q) => item("aml-client-checks").openQuestions?.includes(q.number));
  assert.ok(asked.some((q) => /12AA/.test(q.question) && /amounts/.test(q.question)));
  assert.equal(mark("PMLA", "12AA(1)").mark, "Needs officer decision");
});

test("the money-laundering Act is marked section by section", () => {
  assert.deepEqual(mark("PMLA", "12(3)").items, ["aml-records"]);
  assert.deepEqual(mark("PMLA", "12(4)").items, ["aml-records"]);
  for (const p of ["12A(2)", "13(1A)", "13(2)", "17(1A)", "50(3)"]) assert.deepEqual(mark("PMLA", p).items, ["aml-authority-orders"], p);
  for (const p of ["3", "5", "14", "26", "45", "70", "72A", "Schedule"]) assert.equal(mark("PMLA", p).mark, "Not a duty", p);
});

test("the disclosure, advertisement and accessibility circulars are marked", () => {
  assert.deepEqual([mark("DD-2025", "2.3").mark, mark("DD-2025", "2.3").items], ["Event-based duty", ["material-change-current"]]);
  assert.deepEqual(mark("DD-2025", "2.2").items, ["material-change-current"]);
  assert.deepEqual(mark("DD-2025", "Template 16").items, ["before-client-signs"]);
  assert.deepEqual([mark("AD-2026", "5").mark, mark("AD-2026", "5").items], ["Event-based duty", ["advertisement-code"]]);
  assert.deepEqual(mark("AD-2026", "4(vii)").items, ["advertisement-code"]);
  assert.deepEqual(mark("AD-2026", "7").items, ["advertisement-code"]);
  assert.equal(mark("AD-2026", "6").mark, "Not a duty");
  assert.match(mark("AD-2026", "13").excludes ?? "", /mutual funds/i);
  assert.match(mark("AD-2026", "14").excludes ?? "", /bond/i);
  assert.deepEqual([mark("ACCESS-2026", "3").mark, mark("ACCESS-2026", "3").items], ["Duty with deadline", ["accessibility-audit"]]);
  assert.deepEqual(mark("ACCESS-2025", "Table A row 4").items, ["accessibility-audit"]);
  assert.deepEqual(mark("ACCESS-2025", "Table A row 5").items, ["accessibility-annual"]);
});

test("every document with PMS duties that was read in full is marked paragraph by paragraph", () => {
  const marked = new Set<string>(REGISTER.map((r) => r.doc));
  for (const d of DOCUMENTS) {
    if (!needsReading(d) || d.read !== "In full" || d.verdict !== "Has PMS duties" || d.pending) continue;
    assert.ok(d.source && marked.has(d.source), `${d.id}: read, has duties, no marks`);
  }
});

test("nothing is unread. The two documents not read in full are named", () => {
  assert.equal(countDocuments().unread, 0);
  const left = DOCUMENTS.filter((d) => needsReading(d) && d.read !== "In full").map((d) => `${d.id}: ${d.read}`).sort();
  assert.deepEqual(left, ["gov-it-act: In part", "gov-it-rules: In part"]);
});

test("the warning stays until every document is read in full", () => {
  const none = { unread: 0, part: 0, couldNotOpen: 0 };
  assert.equal(missingText(none), null);
  assert.equal(missingText({ ...none, unread: 5 }), "5 documents not yet read. Duties may be missing.");
  assert.equal(missingText({ ...none, unread: 1 }), "1 document not yet read. Duties may be missing.");
  assert.equal(missingText({ ...none, couldNotOpen: 2, part: 1 }), "2 documents could not be opened, 1 document read only in part. Duties may be missing.");
  assert.equal(missingText({ unread: 3, part: 0, couldNotOpen: 1 }), "3 documents not yet read, 1 document could not be opened. Duties may be missing.");
});

test("a duty that no SEBI document asks for is 'Required by law', not 'Required by SEBI'", () => {
  const notSebi = ["official FIU-IND site", "official Income Tax site", "official CERT-In site", "official Gazette site", "official Home Ministry site", "central KYC registry's site"];
  assert.deepEqual(ALL_ITEMS.filter((i) => i.sources.every((s) => notSebi.includes(SOURCES[s.doc].readFrom))).map((i) => i.id).sort(), ["aif-tax-deducted", "aif-tax-statement-department", "aif-tax-statement-investors", "aml-authority-orders", "kyc-new-registry", "offshore-fund-report", "pan-on-trades"]);
  /* the registry's notices are no law and no SEBI rule */
  assert.equal(item("kyc-new-registry").label, "Our suggestion");
  /* The next two also cite SEBI, but only for the background. SEBI's circular lists
     the reports it wants, without forged notes and cross-border transfers. Its tax
     circular asks for Rules 238 to 240, and corrections are in the Act. */
  const byLaw = ["aml-authority-orders", "aml-other-reports", "fatca-correct-report", "pan-on-trades", "offshore-fund-report", "aif-tax-deducted", "aif-tax-statement-department", "aif-tax-statement-investors"].map(item);
  for (const i of ALL_ITEMS) {
    const labels = [i.label, ...i.steps.map((s) => s.label)];
    assert.equal(labels.includes(byLaw.includes(i) ? "Required by SEBI" : "Required by law"), false, i.id);
  }
  assert.equal(item("aml-authority-orders").label, "Required by law");
});

/* SEBI's letters to single firms. They are its view, not rules, so they may
   explain a duty we already have but never create one. */
test("SEBI's letters to single firms are read, and shown as its view and not as a rule", () => {
  const letters: Record<string, string> = { "sebi-102926": "2026-07-17", "sebi-103723": "2026-08-17", "sebi-106314": "2026-11-20" };
  for (const [id, date] of Object.entries(letters)) {
    const d = DOCUMENTS.find((x) => x.id === id)!;
    assert.deepEqual([d.status, d.read, d.verdict, d.date, d.source], ["Guidance", "In full", "No PMS duties", date, undefined], id);
  }
  const note = (id: string, about: RegExp) => item(id).notes?.find((n) => about.test(n)) ?? "";
  for (const [id, about, says] of [
    ["related-party-limits", /AIF/, /units of your group's own AIFs do count/],
    ["client-money-separate", /pledge/, /client may pledge their own shares/],
    ["investment-rules", /same day/, /cash for each purchase/],
  ] as const) {
    assert.match(note(id, about), says, id);
    assert.match(note(id, about), /SEBI told one firm.*not a rule/, id);
  }
  assert.deepEqual(DOCUMENTS.filter((d) => d.status === "Guidance" && d.read === "Not yet read").map((d) => d.id), []);
});
