/* The work: find new documents, sort, save, draft, and take the officer's
   decisions. Each step is saved before the next one starts, so after a restart
   the work goes on where it stopped. */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { addCalendarDays } from "@/lib/compliance-calendar/dates";
import { dateInIndia } from "@/lib/compliance-calendar/engine";
import { decide, Refusal } from "@/lib/rule-watch/decide";
import { buildInput, checkAnswer, INSTRUCTIONS, parseAnswer, splitText, withoutRepeats, type Refused } from "@/lib/rule-watch/draft";
import { mentions, namedIn, olderParagraphs, type OlderText } from "@/lib/rule-watch/older";
import { approvedDocuments, sayDate } from "@/lib/rule-watch/publish";
import { mustRead, sortDocument, type Verdict } from "@/lib/rule-watch/sort";
import { ordersToAComputer, quoteProblem } from "@/lib/rule-watch/text";
import type { Action, ApprovedDocument, HelperView, Proposal, SourceCheck, WatchItem } from "@/lib/rule-watch/types";
import { ask } from "./ai";
import { loadCalendar } from "./calendar";
import { nameOf, savedText, saveFile, sha256 } from "./files";
import { idOf, open, readFeed, readFiles, readList, readPage, sameRules, WebProblem, type Listed } from "./sebi";
import { loadState, saveState, writeWhole } from "./store";
import type { CalendarFacts, Fingerprint, Held, Settings, State } from "./types";

export interface Places {
  /** the project */
  root: string;
  /** helper-data */
  data: string;
  approved: string;
  fingerprints: string;
}

const AT_ONCE = 4;
/** what the page calls the check of our own documents */
const HELD_NAME = "Documents we hold";
/** Runs over a list, a few at a time. */
async function each<T, R>(list: readonly T[], run: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(list.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, list.length) }, async () => {
    while (next < list.length) { const i = next++; out[i] = await run(list[i]); }
  }));
  return out;
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));
const list = (names: readonly string[], most = 3) => `${names.slice(0, most).join("; ")}${names.length > most ? `; and ${names.length - most} more` : ""}`;
const sameNumber = (n: string) => n.toUpperCase().replace(/[^A-Z0-9]/g, "");
const TAKES_BACK = /\b(?:corrigend(?:um|a)|withdrawn|withdraws|rescind(?:ed|s)?|rescission|supersed(?:ed|es)|stands? repealed)\b/i;
/** A document from this list, with its approved duties, like one the calendar has. */
const asHeld = (i: WatchItem): Held => ({
  id: i.id, source: null, title: i.title, number: i.number, date: i.date, link: i.url, mustRead: true, result: "",
  duties: i.proposals.filter((p) => p.state === "Approved").map((p) => ({ id: p.id, title: p.next.title, quotes: [p.next.quote, ...p.next.more.map((r) => r.quote)], main: true })),
});
/** Said of a second copy. It was closed for that, not for its words. */
const SAME_FILE = "It is the same file as";
/** After so many failures in a row it waits for the officer's "Try again". */
const MOST_TRIES = 12;

export class Watcher {
  private state: State;
  /** empty until start() has loaded the calendar */
  private facts: CalendarFacts = { lastChecked: "", held: [], shared: [], duties: [], limits: [] };
  private busy: string | null = null;
  private working: Promise<void> | null = null;
  private deciding: Promise<unknown> = Promise.resolve();
  private readonly statePath: string;
  private readonly files: string;
  /** the calendar with these approvals in it. It throws when it cannot take them */
  private readonly calendar: (docs: readonly ApprovedDocument[]) => Promise<CalendarFacts>;
  nextCheck: string | null = null;

  constructor(private readonly s: Settings, private readonly at: Places, private readonly now: () => Date = () => new Date(), load?: (docs: readonly ApprovedDocument[]) => Promise<CalendarFacts>) {
    this.statePath = join(at.data, "state.json");
    this.files = join(at.data, "files");
    this.state = loadState(this.statePath);
    this.calendar = load ?? ((docs) => loadCalendar(at.root, join(at.data, "run"), docs));
  }

  /** Loads the calendar, and brings the records and the approved rules together. */
  async start() {
    const live = JSON.parse(readFileSync(this.at.approved, "utf8")) as ApprovedDocument[];
    this.facts = await this.calendar(live);
    const missing = live.filter((d) => !this.state.items.some((i) => i.id === d.id));
    if (missing.length) this.save({ items: [...this.state.items, ...missing.map((d) => this.restored(d))] });
    this.sortAgain();
    /* a stop between a decision and its publication is made good here */
    const wanted = approvedDocuments(this.state.items);
    if (JSON.stringify(wanted) !== JSON.stringify(live)) await this.publish(wanted);
  }

  /** The words in the settings can change, and then "Not relevant" may be wrong.
      A document that the officer closed stays closed. */
  private sortAgain() {
    for (const i of this.state.items) {
      if (i.stage !== "Closed" || i.sorted?.as !== "Not relevant" || i.history.length || i.sorted.why.startsWith(SAME_FILE)) continue;
      const text = i.file && savedText(this.files, i.id, i.file.sha256);
      if (sortDocument({ title: i.title, url: i.url, text }, this.s.sort, this.facts.shared).as !== "Not relevant") this.put(i.id, { stage: "To read", closedFrom: null });
    }
  }

  private save(next: Partial<State>) { this.state = { ...this.state, ...next }; saveState(this.statePath, this.state); }
  private put = (id: string, change: Partial<WatchItem>) => this.save({ items: this.state.items.map((i) => (i.id === id ? { ...i, ...change } : i)) });
  private stamp = () => this.now().toISOString();

  /** The calendar as it is now, for the test replay. */
  known = () => this.facts;

  /** Takes one document as if a list had just shown it. */
  replay(r: Listed): Promise<void> {
    this.save({ items: [this.blank(r.id, r, "Test replay", "Test replay", null)] });
    return this.work(false);
  }

  view(): Omit<HelperView, "replay"> {
    const { items, already, before, lastCheck, sources } = this.state;
    const result = new Map(this.facts.held.map((h) => [h.id, h.result]));
    return { notWatched: this.s.notWatched, already: already.filter((r) => result.has(r.id)).map((r) => ({ ...r, result: result.get(r.id)! })), busy: this.busy, lastCheck, nextCheck: this.nextCheck, sources, ai: this.s.ai.name, items, before: before && { count: before.ids.length, day: before.day } };
  }

  /** Approved rules that came with the project, without this computer's records. */
  private restored(d: ApprovedDocument): WatchItem {
    const at = `${d.readOn}T00:00:00.000Z`;
    const proposals = d.proposals.map((p): Proposal => ({
      id: p.id, rev: 1, does: p.does, next: p.next, check: p.check, state: "Approved", approvedOn: p.approvedOn,
      old: p.old ? (this.facts.duties.find((o) => o.id === p.old) ?? { id: p.old, title: p.old, duty: "", when: "" }) : null,
      history: [{ what: "Approved", by: "Not known here", at: `${p.approvedOn}T00:00:00.000Z`, why: "Approved before. The record of who and why is on another computer." }],
      before: [{ next: p.next, check: p.check, state: "Waiting", approvedOn: null }],
    }));
    return {
      id: d.id, title: d.title, url: d.url, date: d.date, seenIn: "Approved rules", foundAt: at, found: "New document", about: null, stage: "Drafted",
      sorted: { as: "Relevant", why: "Its duties are already approved." }, number: d.number,
      file: { url: d.url, name: nameOf(d.id, d.sha256), sha256: d.sha256, textSha256: "", bytes: 0, savedAt: at, pages: 0, emptyPages: 0, state: "Text" },
      warnings: [], problem: null, draft: null, proposals, history: [], closedFrom: null,
    };
  }

  /* ── the officer ───────────────────────────────────────────────────── */

  /** One decision at a time, so two clicks can never both count. */
  act(a: Action): Promise<void> {
    const run = this.deciding.then(() => this.decideNow(a));
    this.deciding = run.catch(() => undefined);
    return run;
  }

  private async decideNow(a: Action) {
    const item = this.state.items.find((i) => i.id === a.item);
    const text = item?.file ? savedText(this.files, item.id, item.file.sha256) : null;
    const against = text && item ? { text, issued: item.date, limits: this.facts.limits.map((l) => l.fact), older: [] } : null;
    const next = decide(this.state.items, a, { at: this.stamp(), today: dateInIndia(this.now().getTime()) }, against);
    const wanted = approvedDocuments(this.state.items.map((i) => (i.id === next.id ? next : i)));
    const live = approvedDocuments(this.state.items);
    let facts = this.facts;
    if (JSON.stringify(wanted) !== JSON.stringify(live)) {
      try { facts = await this.calendar(wanted); } catch (e) { throw new Refusal(`The calendar cannot take this in, so nothing was changed: ${messageOf(e)}`); }
    }
    /* the work may have saved other documents in the meantime, never this one's decisions */
    this.put(next.id, next);
    if (facts !== this.facts) { this.facts = facts; writeWhole(this.at.approved, `${JSON.stringify(wanted, null, 2)}\n`); }
    if (next.stage === "To draft" || next.stage === "To read") {
      this.tried.delete(next.id + next.stage);
      void this.work(false).catch((e) => console.error("The work failed:", e));
    }
  }

  private async publish(docs: readonly ApprovedDocument[]) {
    this.facts = await this.calendar(docs);
    writeWhole(this.at.approved, `${JSON.stringify(docs, null, 2)}\n`);
  }

  /* ── one round of work ─────────────────────────────────────────────── */

  private wantCheck = false;
  private checking = false;
  /** already tried in this round, so a failure waits for the next one */
  private readonly tried = new Set<string>();

  /** Checks the sites if asked, then reads and drafts. While it works, a second
      call only adds to what is to be done. */
  work(check: boolean): Promise<void> {
    if (check && !this.checking) this.wantCheck = true;
    return (this.working ??= this.rounds().finally(() => { this.working = null; this.busy = null; this.tried.clear(); }));
  }

  private async rounds() {
    for (;;) {
      if (this.wantCheck) {
        [this.wantCheck, this.checking] = [false, true];
        this.tried.clear();
        try { await this.check(); } finally { this.checking = false; }
      }
      const todo = (stage: WatchItem["stage"]) => this.state.items.find((i) => i.stage === stage && !this.tried.has(i.id + stage) && (i.problem?.tries ?? 0) < MOST_TRIES);
      const item = todo("To read") ?? todo("To draft");
      if (!item) return;
      this.tried.add(item.id + item.stage);
      this.busy = `${item.stage === "To read" ? "Reading" : `Drafting with ${this.s.ai.name}`}: ${item.title}`;
      try { await (item.stage === "To read" ? this.read(item) : this.draft(item)); } catch (e) { this.failed(item.id, messageOf(e)); }
      if (!this.wantCheck) this.busy = null;
    }
  }

  private failed(id: string, text: string) {
    const tries = (this.state.items.find((i) => i.id === id)?.problem?.tries ?? 0) + 1;
    this.put(id, { problem: { text, at: this.stamp(), tries } });
  }

  /* ── detect ────────────────────────────────────────────────────────── */

  private async check() {
    this.busy = "Checking SEBI's feed and lists";
    const since = this.state.lastGood ? dateInIndia(Date.parse(this.state.lastGood)) : this.facts.lastChecked;
    const from: Settings["lists"] = [this.s.feed, ...this.s.lists];
    const seen = new Map<string, Listed & { seenIn: string }>();
    const gaps: WatchItem[] = [];
    const sources = await each(from, async ({ name, url, files }): Promise<SourceCheck> => {
      try {
        const page = (await open(url, this.s)).bytes.toString("utf8");
        const rows = (url === this.s.feed.url ? readFeed(page) : files ? readFiles(page, url).map(this.byLink) : readList(page));
        if (!rows.length) return { name, ok: false, text: "It opened, but no documents could be read from it. Its layout may have changed." };
        for (const r of rows) {
          const known = seen.get(r.id);
          seen.set(r.id, { ...r, date: r.date ?? known?.date ?? null, seenIn: known ? `${known.seenIn}, ${name}` : name });
        }
        const oldest = rows.map((r) => r.date).filter((d) => d !== null).sort()[0];
        if (url !== this.s.feed.url && oldest && oldest > since) {
          const why = `The first page of this list goes back only to ${sayDate(oldest)}, and our last full check was on ${sayDate(since)}. Look at the older pages yourself, because we do not see them.`;
          gaps.push({ ...this.blank(`gap-${sha256(url).slice(0, 6)}-${since}`, { title: `Possible gap: ${name}`, url, date: null }, name, "Gap in a list", null), stage: "For the officer", sorted: { as: "Unsure", why } });
        }
        return { name, ok: true, text: `${rows.length} documents listed.` };
      } catch (e) {
        return { name, ok: false, text: messageOf(e) };
      }
    });
    if (!this.state.before) await this.findDates(seen);
    this.take([...seen.values()], sources.filter((x) => x.ok).map((x) => x.name));
    const fresh = gaps.filter((g) => !this.state.items.some((i) => i.id === g.id));
    if (fresh.length) this.save({ items: [...this.state.items, ...fresh] });
    const allOpened = sources.every((x) => x.ok);
    if (sources.some((x) => x.ok)) {
      this.busy = "Checking the documents we hold for changes";
      sources.push(await this.checkHeld());
    } else sources.push({ name: HELD_NAME, ok: false, text: "Not checked now, because no list could be opened. Is this computer online?" });
    this.save({ sources, lastCheck: this.stamp(), ...(allOpened ? { lastGood: this.stamp() } : {}) });
  }

  /** A file that we hold is known by its address. */
  private byLink = <T extends Listed>(r: T): T => ({ ...r, id: this.facts.held.find((h) => h.link === r.url)?.id ?? r.id });

  /** SEBI lists its regulations without dates. A new one must not pass for an old one
      at the first check, so its date is read from its page. */
  private async findDates(seen: Map<string, Listed & { seenIn: string }>) {
    const undated = [...seen.values()].filter((r) => r.date === null && idOf(r.url) && !this.facts.held.some((h) => h.id === r.id));
    await each(undated, async (r) => {
      try { seen.set(r.id, { ...r, date: readPage((await open(r.url, this.s)).bytes.toString("utf8"), r.url).date }); } catch { /* it stays undated, and is read as new */ }
    });
  }

  /** Puts new documents in the list. When a list is read for the first time, its older
      documents count as known. `opened`: the lists that could be read now. */
  private take(rows: readonly (Listed & { seenIn: string })[], opened: readonly string[]) {
    if (!rows.length) return;
    const { before } = this.state;
    const readBefore = before ? (before.lists ?? this.state.sources.map((x) => x.name)) : [];
    const held = new Set(this.facts.held.map((h) => h.id));
    const newer = (r: Listed) => this.facts.held.find((h) => h.mustRead && r.url.includes("/legal/regulations/") && sameRules(h.title) === sameRules(r.title)) ?? null;
    const known = new Set([...held, ...this.state.items.map((i) => i.id), ...(before?.ids ?? [])]);
    const start = addCalendarDays(this.facts.lastChecked, -this.s.lookBackDays);
    const isOld = (r: Listed & { seenIn: string }) => !newer(r) && r.date !== null && r.date < start && !r.seenIn.split(", ").some((l) => readBefore.includes(l));
    const fresh = rows.filter((r) => !known.has(r.id));
    const items = fresh.filter((r) => !isOld(r)).map((r): WatchItem => {
      const about = newer(r);
      return this.blank(r.id, r, r.seenIn, about ? "New version of a held document" : "New document", about);
    });
    const already = new Map([...this.state.already, ...rows.filter((r) => held.has(r.id) && !this.state.items.some((i) => i.id === r.id))].map((r) => [r.id, r]));
    this.save({ already: [...already.values()], before: { ids: [...(before?.ids ?? []), ...fresh.filter(isOld).map((r) => r.id)], day: before?.day ?? start, lists: [...new Set([...readBefore, ...opened])] }, items: [...this.state.items, ...items] });
  }

  private blank = (id: string, r: { title: string; url: string; date: string | null }, seenIn: string, found: WatchItem["found"], about: { id: string; title: string } | null): WatchItem => ({
    id, title: r.title, url: r.url, date: r.date, seenIn, foundAt: this.stamp(), found, about: about && { id: about.id, title: about.title }, stage: "To read",
    sorted: null, number: null, file: null, warnings: [], problem: null, draft: null, proposals: [], history: [], closedFrom: null,
  });

  /** Has a document that we rely on changed without a new number or date? */
  private async checkHeld(): Promise<SourceCheck> {
    const first = existsSync(this.at.fingerprints) ? (JSON.parse(readFileSync(this.at.fingerprints, "utf8")) as Fingerprint[]) : [];
    const prints: Record<string, Fingerprint> = { ...Object.fromEntries(first.map((f) => [f.id, f])), ...this.state.held };
    const mine = this.state.items.filter((i) => i.file && i.sorted?.as !== "Not relevant" && i.found !== "Held document changed").map(asHeld);
    const docs = [...this.facts.held.filter((h) => h.mustRead && !mine.some((m) => m.id === h.id)), ...mine];
    const cannot: string[] = [];
    const found: string[] = [];
    await each(docs, async (d) => {
      const print = prints[d.id];
      if (!print) { cannot.push(d.title); return; }
      try {
        const file = idOf(d.link) ? readPage((await open(d.link, this.s)).bytes.toString("utf8"), d.link).file : d.link;
        if (!file) throw new WebProblem("Its page shows no file any more.");
        const head = await open(file, this.s, "HEAD");
        if (file === print.file && head.modified === print.modified && head.length === print.bytes) return;
        const { bytes, modified } = await open(file, this.s);
        const sha = sha256(bytes);
        const saved = await saveFile(this.files, d.id, file, bytes, this.stamp());
        const next: Fingerprint = { id: d.id, file, modified, bytes: bytes.length, sha256: sha, textSha256: saved.file.textSha256, checkedOn: dateInIndia(this.now().getTime()) };
        if (sha !== print.sha256 && (saved.file.textSha256 !== print.textSha256 || saved.file.state !== "Text")) {
          found.push(d.title);
          this.changed(d, print, next, saved.text);
        }
        this.save({ held: { ...this.state.held, [d.id]: next } });
      } catch (e) {
        if (e instanceof WebProblem && e.gone) { found.push(d.title); this.gone(d); } else cannot.push(`${d.title} (${messageOf(e)})`);
      }
    });
    const checked = docs.length - cannot.length;
    const text = [
      `${checked} of ${docs.length} checked.`,
      found.length ? `Changed or gone: ${list(found)}.` : "No change found.",
      ...(cannot.length ? [`Could not be checked: ${list(cannot)}.`] : []),
    ].join(" ");
    return { name: HELD_NAME, ok: !cannot.length, text };
  }

  private changed(d: Held, old: Fingerprint, next: Fingerprint, text: string | null) {
    const id = `${d.id}-changed-${next.sha256.slice(0, 8)}`;
    if (this.state.items.some((i) => i.id === id)) return;
    /* a quote from a table may never have matched letter for letter */
    const before = savedText(this.files, d.id, old.sha256);
    const lost = text ? d.duties.flatMap((x) => x.quotes.filter((q) => quoteProblem(text, q) && !(before && quoteProblem(before, q))).map((q) => `"${x.title}" relies on words that are no longer in the file: "${q.slice(0, 200)}"`)) : [];
    const warnings = [`The file changed after we read it on ${sayDate(old.checkedOn)}, without a new document from SEBI.`, ...lost];
    const item = this.blank(id, { title: d.title, url: d.link, date: null }, HELD_NAME, "Held document changed", d);
    this.save({ items: [...this.state.items, { ...item, number: d.number, warnings }] });
  }

  private gone(d: Held) {
    const id = `${d.id}-gone`;
    if (this.state.items.some((i) => i.id === id)) return;
    const item = this.blank(id, { title: d.title, url: d.link, date: null }, HELD_NAME, "Held document gone", d);
    const duties = d.duties.length ? `These duties rely on it: ${d.duties.map((x) => x.title).join("; ")}.` : "No duty relies on it.";
    this.save({ items: [...this.state.items, { ...item, number: d.number, stage: "For the officer", sorted: { as: "Unsure", why: "SEBI's site no longer has this document. It may have been moved, corrected or withdrawn." }, warnings: [duties] }] });
  }

  /* ── read and sort ─────────────────────────────────────────────────── */

  private async read(item: WatchItem) {
    const shared = this.facts.shared;
    const close = (sorted: Verdict, more: Partial<WatchItem> = {}) => this.put(item.id, { ...more, sorted, stage: "Closed", closedFrom: "For the officer", problem: null });
    if (!mustRead(item.url, this.s.sort)) return close(sortDocument({ title: item.title, url: item.url, text: null }, this.s.sort, shared));

    const page = idOf(item.url) ? readPage((await open(item.url, this.s)).bytes.toString("utf8"), item.url) : { file: item.url, number: null, date: null, title: null };
    const number = item.number ?? page.number;
    const date = item.date ?? page.date;
    if (!page.file) {
      return this.put(item.id, { number, date, stage: "For the officer", problem: null, sorted: { as: "Unsure", why: "SEBI's page shows no file, so there is nothing to read." }, warnings: [...item.warnings, "Open the page yourself."] });
    }
    const got = await open(page.file, this.s);
    const { file, text } = await saveFile(this.files, item.id, page.file, got.bytes, this.stamp());
    const base = { number, date, file };
    if (item.found !== "Held document changed") this.save({ held: { ...this.state.held, [item.id]: { id: item.id, file: page.file, modified: got.modified, bytes: got.bytes.length, sha256: file.sha256, textSha256: file.textSha256, checkedOn: dateInIndia(this.now().getTime()) } } });

    const twin = this.state.items.find((i) => i.id !== item.id && i.file?.sha256 === file.sha256 && i.found === "New document" && item.found === "New document");
    if (twin) return close({ as: "Not relevant", why: `${SAME_FILE} "${twin.title}", which is already in this list.` }, base);

    const warnings = [...item.warnings];
    let sorted = sortDocument({ title: item.title, url: item.url, text }, this.s.sort, shared);
    if (item.about) {
      const duties = this.facts.held.find((h) => h.id === item.about!.id)?.duties.length ?? 0;
      sorted = duties ? { as: "Relevant", why: `The calendar relies on the version we hold for ${duties} ${duties === 1 ? "duty" : "duties"}.` } : sorted.as === "Not relevant" ? { as: "Unsure", why: `We hold an older version. ${sorted.why}` } : sorted;
    }
    const same = number ? this.others(item).find((h) => h.number && sameNumber(h.number) === sameNumber(number)) : null;
    if (same && !item.about) warnings.push(`It has the same number as "${same.title}", which we already have. It may be a corrected copy.`);
    const named = text && !item.about ? this.named(item, text) : [];
    if (text && named.length && TAKES_BACK.test(`${item.title} ${text}`)) {
      warnings.push(`It speaks of withdrawing, replacing or correcting, and it names documents that the calendar relies on: ${named.map((h) => `"${h.title}" (${h.duties.length} duties)`).join("; ")}.`);
      if (sorted.as === "Not relevant") sorted = { as: "Unsure", why: `${sorted.why} But it may withdraw or correct a document that the calendar relies on.` };
    }
    if (file.state === "Scan") warnings.push(`It is a scan: ${file.emptyPages} of ${file.pages} pages have no text. Read it yourself. Nothing can be drafted from a picture.`);
    else if (file.state === "Unreadable") warnings.push("The file cannot be read by the computer. Open it yourself.");
    else if (file.emptyPages) warnings.push(`${file.emptyPages} of ${file.pages} pages have no text. They may be pictures, so look at them yourself.`);
    const orders = text ? ordersToAComputer(text) : null;
    if (orders) warnings.push(`The document has words that seem to speak to a computer: "${orders}". They were treated as text only. Check its drafts with extra care.`);

    if (sorted.as === "Not relevant" && file.state === "Text") return close(sorted, { ...base, warnings });
    const officer = sorted.as !== "Relevant" || file.state !== "Text";
    this.put(item.id, { ...base, warnings, sorted: sorted.as === "Not relevant" ? { as: "Unsure", why: `${sorted.why} But its text could not be read in full.` } : sorted, stage: officer ? "For the officer" : "To draft", problem: null });
  }

  private others = (item: WatchItem) => [
    ...this.facts.held.filter((h) => h.id !== item.id),
    ...this.state.items.filter((i) => i.id !== item.id && i.file && !i.about).map(asHeld),
  ];

  /** Documents with duties whose number stands in this text. */
  private named(item: WatchItem, text: string): Held[] {
    const flat = sameNumber(text);
    return this.others(item).filter((h) => h.number && h.duties.length && sameNumber(h.number).length > 9 && flat.includes(sameNumber(h.number)));
  }

  /* ── draft ─────────────────────────────────────────────────────────── */

  private async draft(item: WatchItem) {
    const text = item.file && savedText(this.files, item.id, item.file.sha256);
    if (!text) return this.put(item.id, { stage: "To read" });
    const { duties, limits } = this.facts;
    const parts = splitText(text, this.s.ai.lettersPerPart);
    const about = item.about ? `This is ${item.found === "Held document changed" ? "a changed copy" : "a newer version"} of a document that the firm already follows. The existing duties come from the older one. Report only what is different now.` : null;
    const { older, warnings } = await this.olderRules(item, text);
    const against = { text, issued: item.date, limits: limits.map((l) => l.fact), older };
    const all: { proposals: Proposal[]; rejected: Refused[]; notes: string[] } = { proposals: [], rejected: [], notes: [] };
    for (const [n, part] of parts.entries()) {
      const input = buildInput({ title: item.title, number: item.number, date: item.date, text: part, part: parts.length > 1 ? `${n + 1} of ${parts.length}` : null, about, duties, limits, older }, randomBytes(9).toString("hex"));
      const raw = await this.answer(input);
      const got = checkAnswer(raw, against, duties);
      all.proposals.push(...got.proposals);
      all.rejected.push(...got.rejected);
      if (raw.note) all.notes.push(raw.note);
    }
    /* the officer may have closed it while the AI was writing */
    if (this.state.items.find((i) => i.id === item.id)?.stage !== "To draft") return;
    const proposals = withoutRepeats(all.proposals);
    if (!proposals.length) all.notes.push("No duty was drafted. Read the document yourself before you close it.");
    this.put(item.id, {
      stage: "Drafted", proposals, problem: null,
      draft: { at: this.stamp(), by: this.s.ai.name, note: all.notes.join(" ") || null, rejected: all.rejected },
      warnings: parts.length > 1 ? [...warnings, `It is long, so it was read in ${parts.length} parts. A duty that is spread over two parts may be missing.`] : warnings,
    });
  }

  /** The paragraphs of older documents that this one changes, for the AI and for the officer. */
  private async olderRules(item: WatchItem, text: string): Promise<{ older: OlderText[]; warnings: readonly string[] }> {
    const named = mentions(text).length ? namedIn(text, this.others(item)) : [];
    const lost: string[] = [];
    const docs = (await each(named, async (h) => {
      try { return [{ title: h.title, source: h.source, text: await this.textOf(h) }]; } catch (e) { lost.push(`${h.title} (${messageOf(e)})`); return []; }
    })).flat();
    const note = "The AI wrote the drafts without this older document. Compare them with it yourself: ";
    return { older: olderParagraphs(text, docs, this.s.ai.lettersPerPart / 2), warnings: [...item.warnings.filter((w) => !w.startsWith(note)), ...(lost.length ? [`${note}${lost.join("; ")}.`] : [])] };
  }

  /** The text of a document that we hold: the saved copy, or the official file. */
  private async textOf(h: Held): Promise<string> {
    const print = this.state.held[h.id];
    const saved = print && savedText(this.files, h.id, print.sha256);
    if (saved) return saved;
    const file = idOf(h.link) ? readPage((await open(h.link, this.s)).bytes.toString("utf8"), h.link).file : h.link;
    if (!file) throw new Error("its page shows no file");
    const got = await saveFile(this.files, h.id, file, (await open(file, this.s)).bytes, this.stamp());
    if (!got.text) throw new Error("its text cannot be read");
    return got.text;
  }

  /** An answer that is not proper JSON is asked for once more. */
  private async answer(input: string) {
    const get = () => ask(this.s.ai, INSTRUCTIONS, input);
    const first = await get();
    try { return parseAnswer(first); } catch { return parseAnswer(await get()); }
  }
}
