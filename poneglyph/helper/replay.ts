/* The test replay: a circular that we hold is taken as if it came in today. It
   has its own records in helper-data/test-replay and its own approvals, so
   nothing here can reach the real calendar. In the demo, and only there, an
   approval goes to the demo's calendar. It uses the real site and the real AI.
   Without internet or AI, a saved run can be shown instead. It is always called
   "Recorded test", never a live one. */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Refusal } from "@/lib/rule-watch/decide";
import type { Action, ApprovedDocument, HelperView, OldDuty, WatchItem } from "@/lib/rule-watch/types";
import type { DemoCalendar } from "./demo";
import { nameOf } from "./files";
import { EMPTY, saveState } from "./store";
import type { CalendarFacts, Settings } from "./types";
import { Watcher, type Places } from "./watcher";

/** A real run, saved without one official's contact details, in demo/recorded-kyc.json. */
interface Recording { recordedAt: string; item: WatchItem; text: string }

export class Replay {
  /** when the run on the page was recorded. Null for a live one */
  private recordedAt: string | null = null;
  private test: Watcher | null = null;
  private ours: OldDuty[] = [];
  private starting = false;
  /** what was approved in this run */
  private approved = "";

  constructor(private readonly s: Settings, private readonly at: Places, private readonly facts: () => CalendarFacts, private readonly now?: () => Date, private readonly demo: DemoCalendar | null = null) {}

  view(): HelperView["replay"] {
    const { name } = this.s.replay;
    const v = this.test?.view();
    return { name, busy: v?.busy ?? null, items: v?.items ?? [], ours: this.ours, recordedAt: this.recordedAt, hasRecording: existsSync(this.recording), toDemo: !!this.demo };
  }

  private get recording() { return join(this.at.root, "demo", "recorded-kyc.json"); }

  /** the reading and drafting, which goes on after start() is done */
  work: Promise<void> = Promise.resolve();

  /** Starts again from nothing. A second click while it works does nothing. */
  async start(recorded = false): Promise<void> {
    if (this.starting || this.test?.view().busy) return;
    this.starting = true;
    try { await this.begin(recorded); } finally { this.starting = false; }
  }

  private async begin(recorded: boolean) {
    if (recorded && !existsSync(this.recording)) throw new Refusal("There is no recorded test on this computer.");
    const saved = recorded ? (JSON.parse(readFileSync(this.recording, "utf8")) as Recording) : null;
    const all = this.facts();
    const doc = all.held.find((h) => h.id === this.s.replay.document);
    if (!doc) throw new Refusal("The document for the test replay is not in the calendar.");
    /* the calendar as it was without this circular */
    const its = new Set(doc.duties.filter((d) => d.main).map((d) => d.id));
    const before: CalendarFacts = { ...all, held: all.held.filter((h) => h !== doc), duties: all.duties.filter((d) => !its.has(d.id)) };
    const data = join(this.at.data, "test-replay");
    rmSync(data, { recursive: true, force: true, maxRetries: 5 });
    mkdirSync(data, { recursive: true });
    const approved = join(data, "approved.json");
    writeFileSync(approved, "[]\n");
    this.approved = approved;
    this.demo?.publish([]);
    if (saved) {
      mkdirSync(join(data, "files"));
      writeFileSync(join(data, "files", `${nameOf(saved.item.id, saved.item.file!.sha256)}.txt`), saved.text);
      saveState(join(data, "state.json"), { ...EMPTY, items: [saved.item] });
    }
    const test = new Watcher(this.s, { ...this.at, data, approved }, this.now, async (docs) => { await this.demo?.check(docs); /* a new object: the watcher saves only when the calendar changed */ return { ...before }; });
    await test.start();
    [this.test, this.ours] = [test, all.duties.filter((d) => its.has(d.id))];
    this.recordedAt = saved?.recordedAt ?? null;
    if (saved) return;
    this.work = test.replay({ id: doc.id, title: doc.title, url: doc.link, date: doc.date }).catch((e) => console.error("The test replay failed:", e));
  }

  act(a: Action): Promise<void> {
    if (!this.test) throw new Refusal("Start the test replay first.", true);
    return this.test.act(a).then(() => this.demo?.publish(JSON.parse(readFileSync(this.approved, "utf8")) as ApprovedDocument[]));
  }
}
