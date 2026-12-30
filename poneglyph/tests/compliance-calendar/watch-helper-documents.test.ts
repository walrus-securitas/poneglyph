/* New rules: the helper, when a site, a file or a document is not as expected. On a made-up SEBI
   site with a made-up AI. Nothing here opens the real site. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { Watcher } from "@/helper/watcher";
import { NOW, RULE, page, pms, site, make, click, text } from "./fake-helper";

test("the site is down, or there is no internet: it says so and loses nothing", async () => {
  const { w, s, places } = await make([pms(990011)]);
  site.down = 503;
  const from = site.opened.length;
  await w.work(true);
  assert.match(text(w.view()), /refused or failed \(503\)/);
  const asked = site.opened.slice(from);
  assert.ok(asked.length > 0);
  assert.equal(new Set(asked).size, asked.length, "a refusal is not asked again");
  assert.equal(w.view().items.length, 0);
  assert.equal(w.view().before, null, "a failed first check does not count as the first check");
  site.down = null;
  const cut = new Watcher({ ...s, officialHosts: ["127.0.0.1", "no-such-host.invalid"], feed: { name: "Feed", url: "https://no-such-host.invalid/rss" }, lists: [{ name: "Circulars", url: "https://no-such-host.invalid/list" }] }, places, NOW);
  await cut.start(); await cut.work(true);
  assert.match(text(cut.view()), /was not found. Check the internet connection/);
  assert.match(cut.view().sources.at(-1)!.text, /^Not checked now, because no list could be opened/, "it does not try every document we hold");
  await w.work(true);
  assert.equal(w.view().items[0].stage, "Drafted");
});

test("a page with no readable rows is a failure, not 'nothing new'", async () => {
  const { w } = await make([]);
  await w.work(true);
  assert.match(text(w.view()), /false It opened, but no documents could be read/);
});

test("the same file under two numbers is taken once, and the same number twice is pointed out", async () => {
  const twin = pms(990021);
  const { w, find } = await make([twin, { ...twin, n: 990022 }, { ...pms(990023), number: "HO/99/990021/2026-TEST" }]);
  await w.work(true);
  assert.match(find(990022).sorted!.why, /same file as "Test circular 990021"/);
  assert.match(find(990023).warnings.join(" "), /same number as "Test circular 990021"/);
});

test("a document that changes silently is found, with the duties that lose their words", async () => {
  const { w, places, find } = await make([pms(990031)]);
  await w.work(true);
  await w.act(click(find(990031), "approve"));
  await w.work(true);
  assert.equal(w.view().items.length, 1, "unchanged: nothing new");
  site.docs[0] = { ...pms(990031), pages: [page("All Portfolio Managers", `3.1 ${RULE.replace("five", "two")}`)], modified: "Thu, 24 Dec 2026 09:00:00 GMT" };
  await w.work(true);
  const changed = w.view().items.find((i) => i.found === "Held document changed")!;
  assert.match(changed.warnings.join(" "), /relies on words that are no longer in the file/);
  assert.equal(changed.about!.id, "sebi-990031");
  assert.match(readFileSync(join(places.data, "asked.txt"), "utf8"), /changed copy of a document/);
  await w.work(true);
  assert.equal(w.view().items.length, 2, "told once, not every hour");
  site.gone.add(990031);
  await w.work(true); await w.work(true);
  const gone = w.view().items.filter((i) => i.found === "Held document gone");
  assert.equal(gone.length, 1);
  assert.match(gone[0].warnings.join(" "), /Tell the KRA about a closed account/);
});

test("a circular that takes back one we rely on goes to the officer", async () => {
  const { w, find } = await make([pms(990041)]);
  await w.work(true);
  await w.act(click(find(990041), "approve"));
  site.docs.push({ n: 990042, title: "Withdrawal of a circular", pages: [page("All Clearing Corporations", "1. The circular HO/99/990041/2026-TEST of the regulator stands withdrawn.")] });
  await w.work(true);
  assert.deepEqual([find(990042).sorted!.as, find(990042).stage], ["Unsure", "For the officer"]);
  assert.match(find(990042).warnings.join(" "), /withdrawing, replacing or correcting.*Test circular 990041/);
});

test("a scan and a broken file are flagged, and nothing is drafted from them", async () => {
  const { w, find } = await make([{ ...pms(990051), title: "Circular for Portfolio Managers", pages: [[], []] }, { ...pms(990052), title: "Second one for Portfolio Managers", pdf: Buffer.from("<html>not a pdf</html>") }]);
  await w.work(true);
  assert.deepEqual([find(990051).file!.state, find(990051).stage], ["Scan", "For the officer"]);
  assert.match(find(990051).warnings.join(" "), /2 of 2 pages have no text/);
  assert.deepEqual([find(990052).file!.state, find(990052).stage], ["Unreadable", "For the officer"]);
  await assert.rejects(w.act(click(find(990051), "draft", { proposal: undefined })), /not in the list|no text/);
});

test("a very long document is read in parts, and a repeated duty is kept once", async () => {
  const { w, s, places, find } = await make([pms(990061, { pages: [page("All Portfolio Managers", `3.1 ${RULE}`), ...Array.from({ length: 30 }, (_, p) => Array.from({ length: 50 }, (_, l) => `Line ${l} of page ${p} is about the business of the firm and its clients.`))] })]);
  const small = new Watcher({ ...s, ai: { ...s.ai, lettersPerPart: 20000 } }, places, NOW);
  await small.start(); await small.work(true);
  const i = small.view().items[0];
  assert.match(i.warnings.join(" "), /read in \d+ parts/);
  assert.equal(i.proposals.length, 1);
  assert.equal(find(990061), undefined);
  assert.ok(readFileSync(join(places.data, "asked.txt"), "utf8").split("=====").length > 4, String(w));
});
