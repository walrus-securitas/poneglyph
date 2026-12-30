/* Duties marked done. A record belongs to one duty and one period, so a duty
   that repeats comes back for its next period. Nothing is taken out of the
   list: an undo is one more record. Pure functions. */
import { isValidDate } from "./dates";
import { coversLabel, formatDate, periodEnds, addMonths, type DatedEntry } from "./engine";
import { DONE_LEAST_LETTERS as LEAST, DONE_MOST_LETTERS as MOST, LIST_MONTHS } from "./settings";
import type { CalendarItem, ISODate } from "./types";

export interface DoneRecord {
  /** duty and period */
  key: string;
  /** its title on that day, because a duty can change later */
  title: string;
  /** the period, in words */
  covers: string;
  what: "Done" | "Undone";
  by: string;
  /** the day it was done, or taken back */
  on: ISODate;
  /** the proof, or why it was taken back */
  note: string;
  /** when it was written down */
  at: string;
}

export type DoneRequest = Pick<DoneRecord, "key" | "covers" | "what" | "by" | "on" | "note">;

/** Which duty and period a record is for. Null for an event without its day. */
export function doneFor(item: CalendarItem, entry: DatedEntry | null, today: ISODate, happenedOn: ISODate | null = null): { key: string; covers: string } | null {
  if (entry) return { key: entry.key, covers: entry.covers ? `For ${entry.covers}` : `Due ${formatDate(entry.due)}` };
  if (item.period.kind === "after-event" || item.happens) return happenedOn ? { key: `${item.id}:on:${happenedOn}`, covers: `It happened on ${formatDate(happenedOn)}` } : null;
  if (item.period.kind === "repeats") {
    const [end] = periodEnds(item.period.every, today, addMonths(today, LIST_MONTHS));
    return { key: `${item.id}:${end}`, covers: `For ${coversLabel(item.period.every, end, false)}` };
  }
  return { key: `${item.id}:once`, covers: "Done once" };
}

/** What counts now: the last record of each duty and period, if it says done. Newest first. */
export function doneNow(records: readonly DoneRecord[]): Map<string, DoneRecord> {
  const last = new Map(records.map((r) => [r.key, r]));
  return new Map([...last].filter(([, r]) => r.what === "Done").sort(([, a], [, b]) => b.at.localeCompare(a.at)));
}

const dutyOf = (key: string) => key.slice(0, key.indexOf(":"));

/** Every record of the same duty, newest first. */
export const historyOf = (records: readonly DoneRecord[], key: string): DoneRecord[] => records.filter((r) => dutyOf(r.key) === dutyOf(key)).reverse();

export class DoneRefusal extends Error {}

/** The list with one more record, or the reason why not. The titles are the duties we have. */
export function addDone(records: readonly DoneRecord[], raw: unknown, titles: ReadonlyMap<string, string>, now: { at: string; today: ISODate }): DoneRecord[] {
  const r = (raw ?? {}) as Record<string, unknown>;
  const text = (name: keyof typeof MOST, what: string) => {
    const s = typeof r[name] === "string" ? r[name].replace(/\s+/g, " ").trim() : "";
    if (s.length < LEAST) throw new DoneRefusal(`Give ${what}.`);
    return s.slice(0, MOST[name]);
  };
  const { key, what, on } = r;
  if (what !== "Done" && what !== "Undone") throw new DoneRefusal("The calendar does not know this action.");
  if (typeof key !== "string" || !/^[\w-]+:(?:once|\d{4}|(?:on:)?\d{4}-\d\d-\d\d)$/.test(key)) throw new DoneRefusal("This is not a duty with a period.");
  const title = titles.get(dutyOf(key));
  if (!title) throw new DoneRefusal("This duty is not in the calendar.");
  if (typeof on !== "string" || !isValidDate(on)) throw new DoneRefusal("Give the day.");
  if (on > now.today) throw new DoneRefusal("The day cannot be in the future.");
  const event = key.match(/:on:(.+)$/)?.[1];
  if (event && (!isValidDate(event) || event > now.today)) throw new DoneRefusal("The day it happened cannot be in the future.");
  if (event && what === "Done" && on < event) throw new DoneRefusal("It cannot be done before it happened.");
  const isDone = doneNow(records).has(key);
  if (what === "Done" && isDone) throw new DoneRefusal("It is already marked done.");
  if (what === "Undone" && !isDone) throw new DoneRefusal("It is not marked done.");
  return [...records, { key, title, covers: text("covers", "the period"), what, by: text("by", "your name"), on, note: text("note", what === "Done" ? "the proof" : "a reason"), at: now.at }];
}
