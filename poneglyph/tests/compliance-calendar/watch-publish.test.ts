/* New rules: an approved duty in the calendar, the brief, Documents Covered and
   Rule Lab. The calendar is built here with made-up approvals. */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import type { ApprovedDocument, ApprovedProposal, DutyDraft } from "@/lib/rule-watch/types";
import { ROOT } from "./fake-site";

const duty = (over: Partial<DutyDraft>): DutyDraft => ({
  title: "Do the new thing", duty: "Do it in time.", who: "Every PMS firm", paragraph: "3.1", quote: "The portfolio manager shall do the new thing within four working days", deadline: { kind: "after-event", event: "It happened", amount: 4, unit: "working days" },
  more: [], older: null, deadlineQuote: null, startsOn: "2027-01-15", startQuote: "with effect from January 15, 2027", oldRule: "Before.", newRule: "Now.", steps: [{ action: "Do it", role: "Operations", evidence: "A note", required: true, daysBefore: 1 }], limit: null, ...over,
});
const approve = (id: string, does: ApprovedProposal["does"], old: string | null, over: Partial<DutyDraft> = {}): ApprovedProposal => ({ id, does, old, check: [], approvedOn: "2026-12-24", next: duty(over) });
const circular = (proposals: ApprovedProposal[], id = "sebi-990001"): ApprovedDocument => ({ id, title: "A made-up circular", url: "https://www.sebi.gov.in/legal/circulars/dec-2026/x_990001.html", date: "2026-12-23", number: "HO/99", sha256: "a".repeat(64), readOn: "2026-12-24", proposals });

let dir: string;
let n = 0;
before(() => { dir = mkdtempSync(join(tmpdir(), "watch-publish-")); });
after(() => rmSync(dir, { recursive: true, force: true }));

/** The real modules, with these approvals in them. */
async function withApproved(docs: readonly ApprovedDocument[]) {
  const file = join(dir, `c${n++}.mjs`);
  const names = { "compliance-calendar/items": "ALL_ITEMS", "compliance-calendar/documents": "DOCUMENTS, dutiesOf", "compliance-calendar/sources": "SOURCES", "compliance-calendar/facts": "FACTS", "compliance-calendar/view": "buildView, inForceText", "compliance-calendar/brief": "buildBrief", "compliance-calendar/holidays": "EXCHANGE_DAYS", "compliance-calendar/engine": "datesFor, deadlineAfter, versionOn", "rule-lab/approved": "RULES_NOW, APPROVED_RULES", "rule-lab/replay": "replayApproved, replayAll", "rule-lab/rules": "LAB_RULES" };
  await build({
    stdin: { contents: Object.entries(names).map(([m, x]) => `export { ${x} } from "@/lib/${m}";`).join("\n"), resolveDir: ROOT, loader: "ts" }, outfile: file, bundle: true, platform: "node", format: "esm", tsconfig: join(ROOT, "tsconfig.json"), logLevel: "silent",
    plugins: [{ name: "approved", setup: (b) => { b.onLoad({ filter: /approved-rules\.json$/ }, () => ({ contents: JSON.stringify(docs), loader: "json" })); } }],
  });
  const m = await import(pathToFileURL(file).href);
  const item = (id: string) => m.ALL_ITEMS.find((i: { id: string }) => i.id === id);
  return { ...m, item };
}

test("a new duty is in the calendar, the brief and Documents Covered", async () => {
  const c = await withApproved([circular([approve("p1", "New duty", null)])]);
  const i = c.item("new-990001-p1");
  assert.equal(i.status, "Drafted by AI, approved by the officer");
  assert.match(c.inForceText(i), /From 15 January 2027/);
  const doc = c.DOCUMENTS.find((d: { id: string }) => d.id === "sebi-990001");
  assert.deepEqual(c.dutiesOf(doc).map((x: { id: string }) => x.id), ["new-990001-p1"]);
  assert.match(JSON.stringify(c.buildView(c.ALL_ITEMS, {}, "2026-12-24", c.EXCHANGE_DAYS)), /new-990001-p1/);
  assert.match(JSON.stringify(c.buildBrief(c.ALL_ITEMS, {}, "2026-12-24", c.EXCHANGE_DAYS)), /Do the new thing|made-up circular/);
  assert.deepEqual(c.APPROVED_RULES.map((r: { title: string; updated: [] }) => [r.title, r.updated.length]), [["Do the new thing", 0]]);
  assert.equal(c.replayApproved()[0].replays.length, 0, "no automatic check yet");
});

test("a duty of an AIF is shown only to a firm that runs that kind", async () => {
  const c = await withApproved([circular([approve("p1", "New duty", null, { firms: ["aif-3"] })]), circular([approve("p1", "New duty", null, { firms: ["pms", "aif-3"], title: "Do it for both" })], "sebi-990002")]);
  const shown = (kind?: string) => { const v = JSON.stringify({ ...c.buildView(c.ALL_ITEMS, kind ? { "runs-aif": kind } : {}, "2026-12-24", c.EXCHANGE_DAYS), hidden: [] }); return [/new-990001-p1/.test(v), /new-990002-p1/.test(v)]; };
  assert.deepEqual([undefined, "aif-1", "aif-3", "not-sure"].map(shown), [[false, true], [false, true], [true, true], [true, true]]);
  assert.equal(c.item("new-990001-p1").alsoFor, undefined);
  assert.match(c.item("new-990002-p1").alsoFor.text, /Category III AIF/);
  const doc = (id: string) => c.DOCUMENTS.find((d: { id: string }) => d.id === id);
  assert.deepEqual([doc("sebi-990001").verdict, doc("sebi-990001").group, doc("sebi-990002").verdict], ["Has AIF duties", 15, "Has PMS duties"]);
});

test("a changed duty replaces the old one from its start date", async () => {
  const c = await withApproved([circular([approve("p1", "Changes a duty", "kyc-upload-kra")])]);
  const old = c.item("kyc-upload-kra");
  assert.deepEqual([old.endsOn, old.replacedBy], ["2027-01-14", "new-990001-p1"]);
  assert.equal(c.versionOn(c.ALL_ITEMS, old, "2027-01-15").id, "new-990001-p1");
  assert.equal(c.versionOn(c.ALL_ITEMS, old, "2027-01-14").id, "kyc-upload-kra");
});

test("every rule of an approved duty has its own source, and the older words have theirs", async () => {
  const more = [{ says: "Keep a note of it.", paragraph: "3.2", quote: "The portfolio manager shall keep a note of the new thing" }];
  const c = await withApproved([circular([approve("p1", "New duty", null, { more, older: { title: "KYC", source: "KYC-MC-2023" as never, paragraph: "84", quote: "the intermediary shall forthwith upload the KYC information" } })])]);
  const i = c.item("new-990001-p1");
  assert.equal(i.duty, "Do it in time. Keep a note of it.");
  assert.deepEqual(i.sources.map((s: { doc: string; paragraph: string }) => [s.doc, s.paragraph]).slice(0, 2), [["NEW-990001", "3.1"], ["NEW-990001", "3.2"]]);
  assert.match(i.sources.at(-1).paragraph, /84 \(before the change\)/);
});

test("one old duty can become two", async () => {
  const c = await withApproved([circular([approve("p1", "Changes a duty", "kyc-upload-kra"), approve("p2", "Changes a duty", "kyc-upload-kra", { title: "The second half" })])]);
  assert.equal(c.item("kyc-upload-kra").endsOn, "2027-01-14");
  assert.ok(c.item("new-990001-p1") && c.item("new-990001-p2"));
});

test("a duty that ends is still in force until its last day, and says why", async () => {
  const c = await withApproved([circular([approve("p1", "Ends a duty", "kyc-upload-kra")])]);
  assert.match(c.inForceText(c.item("kyc-upload-kra")), /Until 14 January 2027, because of SEBI circular of 23 December 2026, 3\.1/);
});

test("days and months counted from a date use the earlier reading", async () => {
  const from = (amount: number, unit: "months" | "calendar days" | "working days") => approve(`p${amount}`, "New duty", null, { deadline: { kind: "after-date", amount, unit, countFrom: "2026-12-23" }, startsOn: null, startQuote: null });
  const c = await withApproved([circular([from(3, "months"), from(30, "calendar days"), from(5, "working days")])]);
  const due = (id: string) => c.datesFor(c.item(id), "2026-12-01", "2027-12-31", c.EXCHANGE_DAYS)[0].due;
  assert.equal(due("new-990001-p3"), "2027-03-22");
  assert.equal(due("new-990001-p30"), "2027-01-21");
  assert.equal(due("new-990001-p5"), "2026-12-29", "23, 24, 25, 28 and 29 December. The calendar shows the date without holidays first, because it is earlier");
});

test("a check goes on with a changed deadline, and stops where the change is of another kind", async () => {
  const base = await withApproved([]);
  const used = base.LAB_RULES.filter((r: { duty: string; broken: unknown }) => JSON.stringify(r.broken).includes(`"due":"${r.duty}"`));
  const rule = used.find((r: { duty: string; until?: string }) => !r.until && base.item(r.duty).period.kind === "after-event" && !base.item(r.duty).endsOn);
  assert.ok(rule, "there is a check with a deadline");
  const same = await withApproved([circular([approve("p1", "Changes a duty", rule.duty)])]);
  const [a] = same.APPROVED_RULES;
  assert.ok(a.updated.length >= 1);
  assert.match(JSON.stringify(a.updated[0].broken), /new-990001-p1/);
  assert.equal(same.RULES_NOW.find((r: { id: string }) => r.id === rule.id).endsOn, "2027-01-14");
  const other = await withApproved([circular([approve("p1", "Changes a duty", rule.duty, { deadline: { kind: "ongoing", note: "It applies." } })])]);
  assert.ok(other.APPROVED_RULES[0].stopped.length >= 1);
  assert.match(other.RULES_NOW.find((r: { id: string }) => r.id === `${rule.id}-new-990001-p1`).noCheck, /No automatic check yet/);
});

test("with nothing approved, every page is as before", async () => {
  const c = await withApproved([]);
  assert.equal(JSON.stringify(c.RULES_NOW), JSON.stringify(c.LAB_RULES));
  assert.equal(c.APPROVED_RULES.length, 0);
});

test("the saved file of approved rules can be read, and the helper is not in the site", () => {
  assert.ok(Array.isArray(JSON.parse(readFileSync(join(ROOT, "lib/rule-watch/approved-rules.json"), "utf8"))));
  for (const f of ["package.json", "wrangler.jsonc", "next.config.ts"]) assert.doesNotMatch(readFileSync(join(ROOT, f), "utf8"), /helper/);
});
