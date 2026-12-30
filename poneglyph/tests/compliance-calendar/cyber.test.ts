/* Cyber duties from SEBI's framework of 2024, its later clarifications, the
   cloud framework and CERT-In's directions. Dates are worked out by hand from
   the documents. 4 January 2027 is a Monday. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DOCUMENTS } from "@/lib/compliance-calendar/documents";
import { applies, deadlineAfter, laterDeadlines } from "@/lib/compliance-calendar/engine";
import { FACTS } from "@/lib/compliance-calendar/facts";
import { ALL_ITEMS, RAW_ITEMS } from "@/lib/compliance-calendar/items";
import { OPEN_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import { expand, REGISTER } from "@/lib/compliance-calendar/paragraphs";
import { planSteps } from "@/lib/compliance-calendar/plan";
import { prepareItems } from "@/lib/compliance-calendar/prepare";
import type { SourceId } from "@/lib/compliance-calendar/sources";

const MONDAY = "2027-01-04";
const item = (id: string) => {
  const found = ALL_ITEMS.find((i) => i.id === id);
  assert.ok(found, `no item ${id}`);
  return found;
};
const after = (id: string, day: string) => {
  const e = deadlineAfter(item(id), day, null);
  return e.kind === "date" ? e.due : e.kind;
};
const all = (id: string) => JSON.stringify(item(id));
const cites = (id: string) => item(id).sources.map((s) => s.doc);
const asks = (id: string, words: RegExp) => {
  const q = OPEN_QUESTIONS.filter((x) => item(id).openQuestions?.includes(x.number));
  assert.ok(q.some((x) => words.test(x.question)), `${id} has no question about ${words}`);
};
const mark = (doc: SourceId, para: string) => {
  const m = REGISTER.find((x) => x.doc === doc)?.marks.find((x) => expand(x.paras).includes(para));
  assert.ok(m, `${doc} ${para} has no mark`);
  return m;
};

/* ── after an incident ── */

test("after a cyber incident five reports are due, 3, 7, 30, 45 and 75 days on", () => {
  assert.equal(after("cyber-after-incident", MONDAY), "2027-01-07");
  const later = laterDeadlines(item("cyber-after-incident"), MONDAY, null);
  assert.deepEqual(later.map((l) => l.due), ["2027-01-11", "2027-02-03", "2027-02-18", "2027-03-20"]);
  /* 20 March 2027 is a Saturday */
  assert.deepEqual(later.map((l) => l.suggested), [null, null, null, "2027-03-19"]);
  assert.deepEqual(later.map((l) => l.within), ["7 days", "30 days", "45 days", "75 days"]);
  assert.match(later.map((l) => l.what).join("|"), /fix.*\|.*cause.*\|.*VAPT.*\|.*forensic/i);
});

test("the extra dates come from the data: a changed period changes the date", () => {
  const facts = { ...FACTS, "incident-cause": { ...FACTS["incident-cause"], value: { kind: "period", amount: 20, unit: "days" } as const } };
  const changed = prepareItems(RAW_ITEMS, facts).find((i) => i.id === "cyber-after-incident")!;
  assert.deepEqual(laterDeadlines(changed, MONDAY, null).map((l) => l.due), ["2027-01-11", "2027-01-24", "2027-02-18", "2027-03-20"]);
});

test("other duties have no extra dates, and a rule not yet in force has none", () => {
  assert.deepEqual(laterDeadlines(item("cyber-recheck"), MONDAY, null), []);
  assert.deepEqual(laterDeadlines({ ...item("cyber-after-incident"), startsOn: "2027-06-01" }, MONDAY, null), []);
});

test("each report's step counts back from its own date, not from the first one", () => {
  const i = item("cyber-after-incident");
  const later = new Map(laterDeadlines(i, MONDAY, null).map((l) => [l.id, l.suggested ?? l.due]));
  const plan = planSteps(i, { deadline: "2027-01-07", event: MONDAY, later }, MONDAY, null);
  const day = (id: string) => plan.get(id)!.date;
  assert.ok(day("interim") <= "2027-01-07");
  assert.ok(day("cause") > "2027-01-20" && day("cause") <= "2027-02-03", day("cause"));
  assert.ok(day("forensic") > "2027-02-18" && day("forensic") <= "2027-03-19", day("forensic"));
});

test("the first alert and the later reports are not listed twice", () => {
  assert.equal(item("cyber-incident").steps.some((s) => /cause/i.test(s.action)), false);
  assert.match(all("cyber-incident"), /Reports after a cyber incident/);
  assert.match(all("cyber-after-incident"), /High or Critical/);
  asks("cyber-after-incident", /count/i);
});

test("a report SEBI sends back must be put right in 15 days", () => {
  assert.equal(after("cyber-report-corrections", MONDAY), "2027-01-19");
});

test("a change to the computer systems is recorded in 3 working days", () => {
  assert.equal(after("cyber-asset-list", MONDAY), "2027-01-07");
  assert.equal(after("cyber-asset-list", "2027-01-07"), "2027-01-12"); // over a weekend
});

/* ── standing duties ── */

test("access is checked twice a year; logs are kept 2 years, 6 months of them online, and 180 days in India", () => {
  assert.match(JSON.stringify(item("cyber-access-review").period), /twice a year/i);
  assert.match(all("cyber-logs"), /2 years/);
  assert.match(all("cyber-logs"), /6 months/);
  assert.match(all("cyber-logs"), /180 days/);
  assert.deepEqual([...new Set(cites("cyber-logs"))].sort(), ["CERTIN-2022", "CYBER-2024"]);
});

test("critical work restarts within 2 hours and loses at most 15 minutes of data", () => {
  assert.match(item("cyber-crisis-plan").duty, /2 hours/);
  assert.match(item("cyber-crisis-plan").duty, /15 minutes/);
  assert.ok(cites("cyber-crisis-plan").includes("CYBER-AUG-2025"));
});

test("software updates: the 1-week limit is not shown as binding on PMS firms, but is an officer question", () => {
  const i = item("cyber-updates");
  assert.doesNotMatch(i.duty, /week/i);
  assert.match(i.duty, /6 months/); // a stop-gap for old systems
  asks("cyber-updates", /1 week/);
  assert.match(mark("CYBER-2024", "PR.MA.S3").reason ?? all("cyber-updates"), /larger/i);
});

test("the same auditor for 3 years, then a 2 year gap, but not for self-certifying firms", () => {
  assert.match(all("cyber-auditor"), /3 years/);
  assert.match(all("cyber-auditor"), /2 years/);
  assert.match(all("cyber-auditor"), /3,000 crore/);
  assert.ok(cites("cyber-auditor").includes("CERTIN-AUDIT-2025"));
});

test("the IT Committee and the other extra rules show only for mid-size firms, or when not sure", () => {
  const i = item("cyber-mid-size");
  assert.deepEqual(i.period.kind === "repeats" && i.period.every, "quarter");
  assert.equal(applies(i, { "aum-band": "mid-size" }), true);
  assert.equal(applies(i, { "aum-band": "small-size" }), false);
  assert.equal(applies(i, { "aum-band": "self-certification" }), false);
  assert.equal(applies(i, {}), true);
});

test("CERT-In must know whom to call, and its own address for reports is on the page", () => {
  assert.ok(cites("cyber-contact").includes("CERTIN-2022"));
  assert.match(JSON.stringify(item("cyber-incident").filing), /incident@cert-in\.org\.in/);
  assert.ok(cites("cyber-incident").includes("CERTIN-2022"));
});

test("fake websites are part of the watch for impersonators, with both sources", () => {
  assert.deepEqual([...new Set(cites("impersonators"))].sort(), ["CYBER-2024", "MC-2025"]);
});

/* ── cloud ── */

test("cloud: 6 months if the provider loses its approval, a yearly review, backups checked twice a year", () => {
  assert.equal(after("cloud-provider-fails", MONDAY), "2027-07-04");
  assert.equal(item("cloud-yearly-review").period.kind, "repeats");
  assert.match(all("cloud-yearly-review"), /twice a year/i);
  for (const id of ["cloud-rules", "cloud-yearly-review", "cloud-provider-fails"]) {
    assert.match(item(id).onlyIf ?? "", /cloud/i, id);
    assert.ok(cites(id).includes("CLOUD-2023"), id);
  }
  asks("cloud-rules", /in India/);
});

/* ── doubts are asked, not hidden ── */

test("two doubts about small firms are officer questions", () => {
  asks("cyber-monitoring", /exempt/i);
  asks("cyber-self-certificate", /CERT-In/);
});

/* ── the documents ── */

test("the cyber documents are read in full, and the replaced advisory is marked replaced", () => {
  const doc = (id: string) => DOCUMENTS.find((d) => d.id === id)!;
  for (const id of ["sebi-85964", "sebi-96329", "sebi-68740", "sebi-90401", "sebi-93734", "sebi-103915", "certin-2022", "certin-audit-2025"]) {
    assert.equal(doc(id)?.read, "In full", id);
    assert.ok(doc(id).verdict, id);
  }
  assert.equal(doc("sebi-68334").status, "Replaced");
  assert.equal(doc("sebi-68740").verdict, "Has PMS duties");
  assert.equal(doc("certin-faq-2022").status, "Guidance");
});

test("every standard of the framework has a mark, and the pause on data in India is recorded", () => {
  const outline = expand(REGISTER.find((r) => r.doc === "CYBER-2024")!.outline);
  const counts = { "GV.OC": 3, "GV.RR": 6, "GV.PO": 5, "GV.OV": 4, "GV.RM": 4, "GV.SC": 8, "ID.AM": 6, "ID.RA": 5, "PR.AA": 17, "PR.AT": 5, "PR.DS": 6, "PR.IP": 17, "PR.MA": 3, "DE.CM": 5, "DE.DP": 5, "RS.MA": 5, "RS.CO": 3, "RS.AN": 5, "RS.IM": 2, "RC.RP": 4, "RC.CO": 3, "RC.IM": 2, "EV.ST": 5 };
  for (const [group, n] of Object.entries(counts)) assert.equal(outline.filter((p) => p.startsWith(`${group}.S`)).length, n, group);
  for (const a of "ABCDEFGHIJKLMNOP") assert.ok(outline.some((p) => p.startsWith(`Annexure ${a}`)), `Annexure ${a}`);
  assert.match(mark("CYBER-2024", "PR.DS.S2").reason ?? "", /paused|on hold/i);
  assert.equal(mark("CYBER-2024", "Annexure O 3.3").mark, "Event-based duty");
  assert.match(mark("CYBER-2024", "EV.ST.S4").excludes ?? "", /larger/i);
  assert.match(mark("CERTIN-2022", "(v)").excludes ?? "", /cloud|data cent/i);
  for (const d of ["CLOUD-2023", "CYBER-AUG-2025", "CYBER-APR-2025", "CYBER-AUG-2026", "CERTIN-AUDIT-2025"] as const) assert.ok(REGISTER.some((r) => r.doc === d), d);
});
