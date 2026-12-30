/* New rules: the helper, from the first check to the approved file. On a made-up SEBI
   site with a made-up AI. Nothing here opens the real site. */
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { sha256 } from "@/helper/files";
import { Watcher } from "@/helper/watcher";
import type { WatchItem } from "@/lib/rule-watch/types";
import { makePdf, makeSettings, type FakeDoc } from "./fake-site";
import { NOW, RULE, page, pms, DUTY, site, real, make, live, click } from "./fake-helper";

test("from a new circular to the calendar, and back with Undo", async () => {
  const { w, places, find } = await make([
    pms(990001),
    { n: 990002, title: "Clearing funds", pages: [page("All Clearing Corporations", "3.1 The corporation shall keep the funds and the records of it.")] },
    { n: 990003, title: "Fund limits", pages: [page("All Mutual Funds", "3.1 A portfolio manager of the group shall follow the same limit.")] },
    { n: 990004, title: "Order in the matter of X", path: "/enforcement/orders/dec-2026/", pages: [["x"]] },
    { ...pms(990005), date: "Jan 05, 2024" },
  ]);
  await w.work(true);
  const v = w.view();
  assert.deepEqual([990001, 990002, 990003, 990004].map((n) => [find(n).sorted!.as, find(n).stage]), [["Relevant", "Drafted"], ["Not relevant", "Closed"], ["Unsure", "For the officer"], ["Not relevant", "Closed"]]);
  assert.equal(find(990005), undefined, "older than the look-back: known, not new");
  assert.equal(v.before!.count, 1);
  assert.equal(find(990001).seenIn.split(", ").sort().join(), "Circulars,Feed", "one document in two lists is one entry");
  assert.ok(!site.opened.some((u) => u.includes("990004.pdf")), "an order is not opened");

  const i = find(990001);
  assert.equal(i.number, "HO/99/990001/2026-TEST");
  assert.equal(i.file!.sha256, sha256(makePdf(site.docs[0].pages)));
  assert.ok(existsSync(join(places.data, "files", i.file!.name)));
  assert.deepEqual(live(places), [], "a draft is not live");

  /* two clicks at the same moment: one counts */
  const both = await Promise.allSettled([w.act(click(i, "approve")), w.act(click(i, "approve"))]);
  assert.deepEqual(both.map((b) => b.status).sort(), ["fulfilled", "rejected"]);
  assert.equal(live(places)[0].proposals.length, 1);
  assert.doesNotMatch(readFileSync(places.approved, "utf8"), /A\. Officer|Read against/, "names and reasons stay on this computer");
  assert.equal(find(990001).proposals[0].history.length, 1);

  /* after a restart nothing is lost and nothing comes twice */
  const again = new Watcher(makeSettings(site, places.data, real), places, NOW);
  await again.start();
  await again.work(true);
  assert.equal(again.view().items.length, v.items.length);
  assert.equal(live(places)[0].proposals.length, 1);

  const now = again.view().items.find((x) => x.id === i.id)!;
  await again.act(click(now, "undo"));
  assert.deepEqual(live(places), []);
  assert.equal(again.view().items.find((x) => x.id === i.id)!.proposals[0].state, "Waiting");
});

test("a circular for AIFs is drafted, and one closed before we looked for AIFs is read again", async () => {
  const aif = (n: number): FakeDoc => ({ n, title: `Fund circular ${n}`, pages: [page("All Alternative Investment Funds", `3.1 ${RULE.replace("portfolio manager", "manager of the fund")}`, `This is document ${n} of the set.`)] });
  const { w, s, places, find } = await make([aif(990030), aif(990031), { n: 990032, title: "Clearing funds", pages: [page("All Clearing Corporations", "3.1 The corporation shall keep the funds and the records of it.")] }], { duties: [{ ...DUTY, firms: ["Category III AIF"] }], note: null });
  await w.work(true);
  assert.match(find(990030).sorted!.why, /only if you run an AIF/);
  await w.act(click(find(990030), "approve"));
  assert.deepEqual(live(places)[0].proposals[0].next.firms, ["aif-3"]);

  const words = s.sort.aif;
  s.sort = { ...s.sort, aif: [] };
  await w.act({ do: "retry", item: "sebi-990031", by: "A. Officer", why: "To test" });
  await w.work(false);
  assert.deepEqual([find(990031).stage, find(990031).sorted!.as], ["Closed", "Not relevant"]);
  const again = async () => {
    const later = new Watcher({ ...s, sort: { ...s.sort, aif: words } }, places, NOW);
    await later.start();
    return [990031, 990032].map((n) => later.view().items.find((i) => i.id === `sebi-${n}`)!.stage);
  };
  assert.deepEqual(await again(), ["Closed", "Closed"], "an officer has handled it, so it stays closed");
  const file = join(places.data, "state.json");
  const state = JSON.parse(readFileSync(file, "utf8"));
  state.items = state.items.map((i: WatchItem) => (i.id === "sebi-990031" ? { ...i, history: [] } : i));
  writeFileSync(file, JSON.stringify(state));
  assert.deepEqual(await again(), ["To read", "Closed"]);
});

test("a document that we hold is listed as held, and a new regulation without a date is not taken for an old one", async () => {
  const held = { n: 105839, title: "The KYC circular", pages: [page("All Intermediaries registered with SEBI", "3.1 x")] };
  const rules = { path: "/legal/regulations/dec-2026/", listDate: "", feed: false as const, pages: [["The portfolio manager shall keep records of it and of the client."]] };
  const { w, find } = await make([held, { n: 990021, title: "SEBI (Portfolio Managers) (Amendment) Regulations, 2026", date: "Dec 21, 2026", ...rules }, { n: 990022, title: "SEBI (Old) Regulations, 2010", date: "Dec 21, 2010", ...rules }], { duties: [], note: null });
  await w.work(true);
  assert.deepEqual(w.view().already.map((d) => [d.id, /duties in the calendar/.test(d.result)]), [["sebi-105839", true]]);
  assert.equal(find(105839), undefined, "it is not sorted again");
  assert.equal(find(990021).sorted!.as, "Relevant");
  assert.equal(find(990022), undefined);
  assert.equal(w.view().before!.count, 1);
  assert.ok(w.view().notWatched.length > 0);
});

test("a list that we add later: its old documents are known, its new ones are not", async () => {
  const { w, s, places } = await make([pms(990040)]);
  await w.work(false);
  const row = (date: string, name: string) => `<tr><td>${date}</td><td><ul><li><a href="/faq/${name}.pdf">${name}</a></li></ul></td></tr>`;
  const list = { name: "Questions and answers", url: `${site.base}/files`, files: true };
  const later = async () => { const x = new Watcher({ ...s, lists: [...s.lists, list] }, places, NOW); await x.start(); await x.work(true); return x.view(); };
  site.files = "";
  assert.equal((await later()).items.length, 1, "the list cannot be read yet");
  site.files = `<table>${row("05 Nov, 2026", "Fresh")}${row("05 Jan, 2020", "Old")}</table>`;
  const v = await later();
  assert.deepEqual(v.items.map((i) => i.title).sort(), ["Fresh", "Test circular 990040"]);
  assert.equal(v.before!.count, 1);
  /* from now on, whatever the list adds is new, also with an old date */
  site.files = `<table>${row("05 Nov, 2026", "Fresh")}${row("05 Jan, 2020", "Old")}${row("06 Jan, 2020", "Late")}</table>`;
  assert.ok((await later()).items.some((i) => i.title === "Late"));
  /* and a further check still knows the old ones */
  assert.deepEqual((await later()).items.map((i) => i.title).sort(), ["Fresh", "Late", "Test circular 990040"]);
});
