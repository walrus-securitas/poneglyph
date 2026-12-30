/* The demo's own records, in helper-data/demo. Made on the first start after a
   reset. The sample duties are marked done so that the page looks like a firm
   that keeps its list, and each record says that it is a sample. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { doneFor, type DoneRecord } from "@/lib/compliance-calendar/done";
import { dateInIndia } from "@/lib/compliance-calendar/engine";
import { EXCHANGE_DAYS } from "@/lib/compliance-calendar/holidays";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { EVERYTHING } from "@/lib/compliance-calendar/settings";
import { buildView, rowLabel } from "@/lib/compliance-calendar/view";
import type { ApprovedDocument } from "@/lib/rule-watch/types";
import { loadCalendar } from "./calendar";
import { writeWhole } from "./store";

/** So many of the latest dates stay late, to show what late looks like. */
export const LEFT_LATE = 2;
export const SAMPLE_BY = "Sample officer (made up)";
export const SAMPLE_NOTE = "Sample record for the demo. Nothing was really filed.";

/** Every date that has gone by is marked done, except the newest that always apply and have a certain date. */
export function sampleDone(at: Date): DoneRecord[] {
  const today = dateInIndia(at.getTime());
  const { overdue, overdueOlder } = buildView(ALL_ITEMS, EVERYTHING, today, EXCHANGE_DAYS);
  const late = new Set(overdue.filter((e) => !e.item.onlyIf && rowLabel(e.item, e) === null && !e.item.appliesTo.decidedBy).slice(0, LEFT_LATE));
  return [...overdue, ...overdueOlder].filter((e) => !late.has(e)).map((e) => ({
    ...doneFor(e.item, e, today)!, title: e.item.title, what: "Done", by: SAMPLE_BY, on: e.due, note: SAMPLE_NOTE, at: at.toISOString(),
  }));
}

/** The list that the demo's pages read: what was approved on the normal list, and in the test run. */
export class DemoCalendar {
  private test: readonly ApprovedDocument[] = [];
  constructor(private readonly at: { root: string; data: string; approved: string; pages: string }) {}

  private together(test: readonly ApprovedDocument[]): ApprovedDocument[] {
    const own = JSON.parse(readFileSync(this.at.approved, "utf8")) as ApprovedDocument[];
    return [...own, ...test.filter((t) => !own.some((o) => o.id === t.id))];
  }
  /** Throws when a page could not take these in. */
  async check(test: readonly ApprovedDocument[]) { await loadCalendar(this.at.root, join(this.at.data, "run"), this.together(test)); }
  publish(test = this.test) {
    this.test = test;
    const text = `${JSON.stringify(this.together(test), null, 2)}\n`;
    if (text !== readFileSync(this.at.pages, "utf8")) writeWhole(this.at.pages, text);
  }
}

export function setUpDemo(at: { data: string; approved: string; pages: string }, now: Date) {
  mkdirSync(join(at.data, "run"), { recursive: true });
  for (const list of [at.approved, at.pages]) if (!existsSync(list)) writeFileSync(list, "[]\n");
  const done = join(at.data, "done.json");
  if (!existsSync(done)) writeFileSync(done, JSON.stringify(sampleDone(now), null, 1));
}
