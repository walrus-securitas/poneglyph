/* The list of duties marked done, in helper-data/done.json. Lines are only ever added. */
import { existsSync, readFileSync } from "node:fs";
import { addDone, DoneRefusal, type DoneRecord } from "@/lib/compliance-calendar/done";
import { dateInIndia } from "@/lib/compliance-calendar/engine";
import { Refusal } from "@/lib/rule-watch/decide";
import { keepCopy, writeWhole } from "./store";

export class DoneBook {
  private list: readonly DoneRecord[];

  constructor(private readonly path: string, private readonly titles: () => ReadonlyMap<string, string>, private readonly now: () => Date = () => new Date()) {
    this.list = this.read();
  }

  /** Never starts empty when there is a list that cannot be read: that would lose records. */
  private read(): DoneRecord[] {
    const there = [this.path, `${this.path}.bak`].filter((p) => existsSync(p));
    for (const p of there) {
      try { const l = JSON.parse(readFileSync(p, "utf8")); if (Array.isArray(l)) return l; } catch { /* the copy is tried next */ }
    }
    if (there.length) throw new Error(`The list in ${this.path} cannot be read. Move the file away to start again.`);
    return [];
  }

  view = () => ({ records: this.list });

  add(raw: unknown) {
    const at = this.now();
    try {
      const next = addDone(this.list, raw, this.titles(), { at: at.toISOString(), today: dateInIndia(at.getTime()) });
      keepCopy(this.path);
      writeWhole(this.path, JSON.stringify(next, null, 1));
      this.list = next;
    } catch (e) { throw e instanceof DoneRefusal ? new Refusal(e.message) : e; }
  }
}
