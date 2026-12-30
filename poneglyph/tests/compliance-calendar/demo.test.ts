/* The demo: its own records, sample records that say so, a recorded run that is
   never called live, and a top of the page that says the same as the lists. */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { build } from "esbuild";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Calendar } from "@/app/compliance-calendar/Calendar";
import { FirstLook } from "@/app/compliance-calendar/FirstLook";
import { ReplaySection } from "@/app/rule-lab/Replay";
import { DemoCalendar, LEFT_LATE, SAMPLE_BY, SAMPLE_NOTE, sampleDone, setUpDemo } from "@/helper/demo";
import { DoneBook } from "@/helper/done";
import { placesOf } from "@/helper/main";
import { Replay } from "@/helper/replay";
import { doneNow } from "@/lib/compliance-calendar/done";
import { formatDate, type FirmAnswers } from "@/lib/compliance-calendar/engine";
import { EXCHANGE_DAYS } from "@/lib/compliance-calendar/holidays";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { buildView } from "@/lib/compliance-calendar/view";
import { replayAifTopics, replayTopics } from "@/lib/rule-lab/replay";
import { cleanText, quoteProblem } from "@/lib/rule-watch/text";
import { NAV_ITEMS, PMS_GROUP } from "@/lib/nav";
import { ROOT } from "./fake-site";
import { NOW, click, make } from "./fake-helper";

const plain = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

test("the demo never uses the real records or approvals", () => {
  const [demo, real] = [placesOf("x", true), placesOf("x", false)];
  assert.equal(real.approved, join("x", "lib", "rule-watch", "approved-rules.json"));
  assert.equal(real.data, join("x", "helper-data"));
  assert.ok(demo.data.startsWith(join("x", "helper-data", "demo")) && demo.approved.startsWith(demo.data) && demo.pages.startsWith(demo.data));
  assert.equal(demo.pages, join("x", "helper-data", "demo", "approved-rules.json"));
  const run = readFileSync(join(ROOT, "helper/run.mjs"), "utf8");
  assert.match(run, /DEMO_APPROVALS: "\.\/helper-data\/demo\/approved-rules\.json"/, "the page reads the same file as the demo's helper");
  assert.doesNotMatch(readFileSync(join(ROOT, "demo/reset.mjs"), "utf8"), /approved-rules|lib\//);
});

test("the sample records leave the newest late duties, say that they are samples, and are read by the helper", () => {
  for (const day of ["2026-12-27T06:00:00Z", "2027-01-20T06:00:00Z", "2027-04-02T06:00:00Z"]) {
    const [records, today] = [sampleDone(new Date(day)), day.slice(0, 10)];
    assert.ok(records.length > 5 && records.every((r) => r.by === SAMPLE_BY && r.note === SAMPLE_NOTE && r.on < today));
    const v = buildView(ALL_ITEMS, {}, today, EXCHANGE_DAYS, new Set(doneNow(records).keys()));
    assert.equal(v.overdue.length, LEFT_LATE, day);
    assert.equal(v.overdueOlder.length, 0, day);
  }
  const data = mkdtempSync(join(tmpdir(), "demo-test-"));
  try {
    const at = { data, approved: join(data, "own-approvals.json"), pages: join(data, "approved-rules.json") };
    setUpDemo(at, new Date("2026-12-27T06:00:00Z"));
    const book = new DoneBook(join(data, "done.json"), () => new Map(ALL_ITEMS.map((i) => [i.id, i.title])));
    assert.ok(book.view().records.length > 5);
    assert.equal(readFileSync(at.approved, "utf8"), "[]\n");
    setUpDemo(at, new Date("2027-04-02T06:00:00Z"));
    assert.equal(new DoneBook(join(data, "done.json"), () => new Map()).view().records.length, book.view().records.length, "a restart keeps what is there");
  } finally { rmSync(data, { recursive: true, force: true }); }
});

test("the recorded run is a real one: its quotes stand in the official text, and it is never called live", async () => {
  const { w, s, places } = await make([]);
  const r = new Replay(s, places, w.known, NOW);
  assert.equal(r.view()!.hasRecording, true);
  await r.start(true); await r.work;
  const v = r.view()!;
  const [i] = v.items;
  assert.deepEqual([v.items.length, i.stage, i.found, v.busy], [1, "Drafted", "Test replay", null]);
  assert.equal(v.recordedAt, i.draft!.at);
  assert.ok(i.proposals.length > 5 && i.proposals.every((p) => p.state === "Waiting"));
  const saved = JSON.parse(readFileSync(join(ROOT, "demo/recorded-kyc.json"), "utf8")) as { text: string };
  const text = cleanText(saved.text);
  /* an official's name and contact details were taken out of the saved text, so
     only the recorded fingerprint can still be compared */
  assert.match(text, /\[name and contact details removed\]/);
  assert.equal(i.file!.textSha256, (JSON.parse(readFileSync(join(ROOT, "helper/held-files.json"), "utf8")) as { id: string; textSha256: string }[]).find((h) => h.id === i.id)!.textSha256, "and the one we hold");
  for (const p of i.proposals) for (const q of [p.next.quote, ...p.next.more.map((m) => m.quote)]) assert.equal(quoteProblem(text, q), null, q);
  assert.ok(!existsSync(join(places.data, "asked.txt")), "no AI was asked");
  /* a decision stays in the test */
  await r.act(click(i, "approve", { test: true }));
  assert.equal(r.view()!.items[0].proposals[0].state, "Approved");
  assert.equal(readFileSync(places.approved, "utf8"), "[]\n");
  assert.match(readFileSync(join(ROOT, "app/new-rules/NewRules.tsx"), "utf8"), /Recorded test\. This is not live\./);
});

test("the top of the calendar names the same late and next duties as the lists, with a step to do", () => {
  const answers: FirmAnswers = {};
  for (const today of ["2026-12-27", "2027-01-31", "2027-04-01", "2028-02-29"]) {
    const view = buildView(ALL_ITEMS, answers, today, EXCHANGE_DAYS);
    const top = plain(renderToStaticMarkup(createElement(FirstLook, { view, today })));
    const late = [...view.overdue, ...view.overdueOlder];
    assert.match(top, new RegExp(`Overdue ${late.length} `));
    for (const e of [...late.slice(0, 2), view.nextDeadline!]) {
      assert.ok(top.includes(e.item.title) && top.includes(formatDate(e.due)), `${today} ${e.key}`);
      assert.ok(e.item.steps.some((st) => top.includes(st.action)), `${today}: a step for ${e.key}`);
    }
    /* the links go to rows that are on the page */
    const page = renderToStaticMarkup(createElement(Calendar, { date: today }));
    for (const e of view.overdue.slice(0, 2)) assert.ok(page.includes(`id="row-${e.key}"`), e.key);
    if (view.nextDeadline!.due <= view.windowEnd) assert.ok(page.includes(`id="row-${view.nextDeadline!.key}"`));
    const ids = [...page.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, "no id twice");
  }
});

test("nothing late: the top says so", () => {
  const all = buildView(ALL_ITEMS, {}, "2026-12-27", EXCHANGE_DAYS);
  const view = buildView(ALL_ITEMS, {}, "2026-12-27", EXCHANGE_DAYS, new Set([...all.overdue, ...all.overdueOlder].map((e) => e.key)));
  assert.match(plain(renderToStaticMarkup(createElement(FirstLook, { view, today: "2026-12-27" }))), /Overdue 0 Nothing is late\./);
});

test("the menu has the five PMS and AIF pages first, together, and the broker pages after them", () => {
  const groups = NAV_ITEMS.map((i) => i.group);
  assert.equal(groups.lastIndexOf(PMS_GROUP), 4);
  assert.equal(groups.filter((g) => g === PMS_GROUP).length, 5);
  assert.equal(new Set(NAV_ITEMS.map((i) => i.href)).size, NAV_ITEMS.length);
});

/** The three pages as a reader gets them, with this list of approvals. */
async function pagesWith(approvals: string, demo: boolean): Promise<Record<"calendar" | "brief" | "documents", string>> {
  const dir = mkdtempSync(join(tmpdir(), "demo-pages-"));
  const outfile = join(dir, "pages.mjs");
  try {
    await build({
      stdin: { resolveDir: ROOT, loader: "tsx", contents: `
        import { renderToStaticMarkup as r } from "react-dom/server";
        import { Calendar } from "@/app/compliance-calendar/Calendar"; import { Brief } from "@/app/compliance-brief/Brief"; import { DocumentsCovered } from "@/app/documents-covered/DocumentsCovered";
        export const calendar = r(<Calendar date="2026-12-27" />), brief = r(<Brief date="2026-12-27" />), documents = r(<DocumentsCovered />);` },
      outfile, bundle: true, platform: "node", format: "esm", jsx: "automatic", tsconfig: join(ROOT, "tsconfig.json"), logLevel: "error",
      define: { "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_DEMO": demo ? '"1"' : "undefined" },
      banner: { js: 'import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);' },
      plugins: [{ name: "approved", setup: (b) => { b.onLoad({ filter: /[\\/]approved-rules\.json$/ }, () => ({ contents: approvals, loader: "json" })); } }],
    });
    const { calendar, brief, documents } = (await import(pathToFileURL(outfile).href)) as Record<string, string>;
    return { calendar: plain(calendar), brief: plain(brief), documents: plain(documents) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("in the demo an approval reaches the calendar, the brief and Documents Covered as demo data, and Undo or a new run takes it away", async () => {
  const { w, s, places } = await make([]);
  const real = readFileSync(join(ROOT, "lib/rule-watch/approved-rules.json"), "utf8");
  const at = { ...places, pages: join(places.data, "pages.json") };
  writeFileSync(at.pages, "[]\n");
  const demo = new DemoCalendar(at);
  const r = new Replay(s, places, w.known, NOW, demo);
  const list = () => JSON.parse(readFileSync(at.pages, "utf8")) as { proposals: { next: { title: string } }[] }[];
  const item = () => r.view()!.items[0];
  await r.start(true);
  assert.equal(r.view()!.toDemo, true);
  await r.act(click(item(), "approve", { test: true }));
  const title = item().proposals[0].next.title;
  assert.deepEqual(list().map((d) => d.proposals.map((p) => p.next.title)), [[title]]);
  demo.publish();
  assert.equal(list().length, 1, "a decision on the normal list keeps it");

  const [before, after, normal] = await Promise.all([pagesWith("[]", true), pagesWith(readFileSync(at.pages, "utf8"), true), pagesWith(readFileSync(at.pages, "utf8"), false)]);
  for (const page of ["calendar", "brief", "documents"] as const) {
    assert.ok(!before[page].includes("Demo data"), page);
    assert.match(after[page], /Demo data/, page);
    assert.ok(!normal[page].includes("Demo data"), `${page}: the mark is only for the demo`);
    if (page !== "documents") assert.ok(after[page].includes(title) && normal[page].includes(title) && !before[page].includes(title), page);
  }
  const found = (t: string) => t.match(/(\d+) documents found/)![1];
  assert.equal(found(after.documents), found(before.documents), "a second copy of a document we hold is not counted");

  await r.act(click(item(), "undo", { test: true }));
  assert.deepEqual(list(), []);
  await r.act(click(item(), "approve", { test: true }));
  assert.equal(list().length, 1);
  await r.start(true);
  assert.deepEqual(list(), [], "a new run starts empty");
  assert.equal(readFileSync(places.approved, "utf8"), "[]\n");
  assert.equal(readFileSync(join(ROOT, "lib/rule-watch/approved-rules.json"), "utf8"), real);
});

test("demo/start.mjs clears the demo by itself, before anything starts", () => {
  const start = readFileSync(join(ROOT, "demo/start.mjs"), "utf8");
  assert.ok(start.indexOf("clearDemo()") > start.indexOf("takenPorts(settings)") && start.indexOf("clearDemo()") < start.indexOf("startBoth(settings"));
});

test("a link to a part of the calendar jumps there, although the page is drawn after it has loaded", () => {
  const page = readFileSync(join(ROOT, "app/compliance-calendar/Calendar.tsx"), "utf8");
  assert.match(page, /if \(ready && part\) document\.getElementById\(part\)\?\.scrollIntoView\(\)/);
  const html = renderToStaticMarkup(createElement(Calendar, { date: "2026-12-27" }));
  for (const f of ["app/compliance-brief/Brief.tsx", "app/new-rules/NewRules.tsx", "app/compliance-calendar/Calendar.tsx"])
    for (const [, part] of readFileSync(join(ROOT, f), "utf8").matchAll(/"(?:\/compliance-calendar\/)?#([a-z-]+)"/g))
      if (!["approved", "test-replay"].includes(part)) assert.ok(html.includes(`id="${part}"`), `${f} links to #${part}`);
});

test("the headline of Rule Replay counts every case on the page, also those for an AIF", () => {
  const of = (aif: boolean) => plain(renderToStaticMarkup(createElement(ReplaySection, { pms: true, aif }))).match(/(\d+) of (\d+) sample cases/)!.slice(1).map(Number);
  const [pms, both] = [replayTopics(), [...replayTopics(), ...replayAifTopics()]].map((t) => t.flatMap((x) => x.replays));
  assert.ok(both.length > pms.length);
  assert.deepEqual([of(false), of(true)], [pms, both].map((r) => [r.filter((x) => x.changed).length, r.length]));
});
