/* Shared by the watch-helper tests: a made-up SEBI site and AI, and a helper on them.
   The tests are in several files so that they run side by side. */
import { readFileSync, rmSync } from "node:fs";
import { after, before } from "node:test";
import { readSettings } from "@/helper/main";
import type { Settings } from "@/helper/types";
import { Watcher } from "@/helper/watcher";
import type { Action, ApprovedDocument, HelperView, WatchItem } from "@/lib/rule-watch/types";
import { answer, makePlaces, makeSettings, ROOT, Site, type FakeDoc } from "./fake-site";
export const NOW = () => new Date("2026-12-24T10:00:00Z");
export const RULE = "The portfolio manager shall, within five working days from the closure of the account, inform the KRA of it.";
export const page = (to: string, ...body: string[]) => ["CIRCULAR", "December 23, 2026", "To,", to, "Sir/ Madam,", "Subject: A test circular of the regulator and its rules", ...body, "4. The provisions of this circular shall come into force with effect from January 15, 2027."];
export const pms = (n: number, more: Partial<FakeDoc> = {}): FakeDoc => ({ n, title: `Test circular ${n}`, pages: [page("All Portfolio Managers", `3.1 ${RULE}`, `This is document ${n} of the set.`)], ...more });
export const DUTY = {
  does: "new", existing: null, title: "Tell the KRA about a closed account", duty: "Tell the KRA within five working days.", who: "Every PMS firm", firms: ["PMS"], paragraph: "3.1", quote: "within five working days from the closure of the account, inform the KRA",
  deadline: { kind: "after-event", event: "A client closed the account", amount: 5, unit: "working days" }, deadlineQuote: null, startsOn: "2027-01-15", startQuote: "shall come into force with effect from January 15, 2027",
  oldRule: null, newRule: null, steps: [{ action: "Tell the KRA", role: "Operations", evidence: "The receipt", required: true, daysBefore: 1 }], limit: null,
};

export let site: Site;
export let real: Settings;
const used: string[] = [];
before(async () => { site = await new Site().start(); real = readSettings(ROOT); });
after(() => { site.stop(); for (const d of used) rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); });

export async function make(docs: FakeDoc[], reply: string | object = { duties: [DUTY], note: null }) {
  site.docs = docs; site.down = null; site.gone.clear();
  const places = makePlaces(); used.push(places.data);
  answer(places.data, reply);
  const s = makeSettings(site, places.data, real);
  const w = new Watcher(s, places, NOW);
  await w.start();
  return { w, s, places, find: (n: number | string) => w.view().items.find((i) => i.id === (typeof n === "number" ? `sebi-${n}` : n))! };
}
export const live = (p: { approved: string }) => JSON.parse(readFileSync(p.approved, "utf8")) as ApprovedDocument[];
export const click = (i: WatchItem, does: string, over = {}) => ({ do: does, item: i.id, proposal: i.proposals[0]?.id, rev: i.proposals[0]?.rev, by: "A. Officer", why: "Read against the circular.", ...over }) as Action;
export const text = (v: Pick<HelperView, "sources">) => v.sources.map((s) => `${s.ok} ${s.text}`).join(" | ");
