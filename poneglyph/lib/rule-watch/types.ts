/* New rules: shared types for the local helper, the "New rules" page and the
   calendar. No rule, number or date here. */
import type { SourceId } from "@/lib/compliance-calendar/sources";
import type { Every, ISODate, Unit } from "@/lib/compliance-calendar/types";
import type { Firm } from "./firms";

/* ── a duty as drafted ───────────────────────────────────────────────── */

/** When a duty is due, in the calendar's own kinds. */
export interface Deadline {
  kind: "after-event" | "after-date" | "fixed-date" | "after-period-end" | "day-of-next-month" | "repeats" | "ongoing" | "not-known";
  /** after-event: what starts the clock */
  event?: string;
  amount?: number;
  unit?: Unit;
  /** after-event: working days that must go by before the period starts */
  waitWorkingDays?: number;
  /** after-date: the day the period is counted from */
  countFrom?: ISODate;
  /** fixed-date */
  date?: ISODate;
  every?: Extract<Every, "month" | "quarter" | "financial year">;
  /** day-of-next-month */
  day?: number;
  /** why there is no date */
  note?: string;
}

export interface DraftStep {
  action: string;
  role: string;
  evidence: string;
  /** the document itself asks for this step */
  required: boolean;
  /** finish it this many working days before the deadline. Our suggestion */
  daysBefore: number | null;
}

/** A number that an automatic check uses, and its new value. */
export interface NewLimit {
  fact: string;
  amount: number;
  quote: string;
}

/** One rule inside a duty. Its own words in the document prove it. */
export interface Rule { says: string; paragraph: string; quote: string }

/** The words of an older document that this duty replaces. */
export interface OlderQuote { title: string; source: SourceId | null; paragraph: string; quote: string }

export interface DutyDraft {
  title: string;
  /** the main rule, which `quote` proves */
  duty: string;
  who: string;
  /** whom it binds. Nothing: only the PMS */
  firms?: readonly Firm[];
  paragraph: string;
  quote: string;
  /** every further rule of this duty */
  more: readonly Rule[];
  older: OlderQuote | null;
  deadline: Deadline;
  /** the words that give the deadline, when they are not in `quote` */
  deadlineQuote: string | null;
  startsOn: ISODate | null;
  startQuote: string | null;
  oldRule: string | null;
  newRule: string | null;
  steps: readonly DraftStep[];
  limit: NewLimit | null;
}

/** A duty that the calendar already has, as shown beside the new one. */
export interface OldDuty {
  id: string;
  title: string;
  duty: string;
  when: string;
  firms?: readonly Firm[];
}

export type Does = "New duty" | "Changes a duty" | "Ends a duty";

export interface Decision {
  what: string;
  by: string;
  /** ISO time */
  at: string;
  why: string;
}

export interface Proposal {
  id: string;
  /** goes up with every decision, so that an old or second click is refused */
  rev: number;
  does: Does;
  old: OldDuty | null;
  /** for "Ends a duty" only the paragraph, quote and start date matter */
  next: DutyDraft;
  /** what the officer must look at */
  check: readonly string[];
  state: "Waiting" | "Approved" | "Rejected";
  approvedOn: ISODate | null;
  history: readonly Decision[];
  /** the versions before each decision, newest last, for Undo */
  before: readonly Pick<Proposal, "next" | "check" | "state" | "approvedOn">[];
}

/* ── a document that was found ───────────────────────────────────────── */

export type Sorted = "Relevant" | "Not relevant" | "Unsure";

export type Found = "Test replay" | "New document" | "Held document changed" | "Held document gone" | "New version of a held document" | "Gap in a list";

export interface SavedFile {
  url: string;
  /** its name in helper-data/files */
  name: string;
  sha256: string;
  textSha256: string;
  bytes: number;
  /** ISO time */
  savedAt: string;
  pages: number;
  /** pages without text, which may be pictures */
  emptyPages: number;
  state: "Text" | "Scan" | "Unreadable";
}

/** Where a document stands. The helper works on the first two by itself. */
export type Stage = "To read" | "To draft" | "For the officer" | "Drafted" | "Closed";

export interface WatchItem {
  id: string;
  title: string;
  url: string;
  date: ISODate | null;
  /** the lists it was seen in */
  seenIn: string;
  foundAt: string;
  found: Found;
  /** the document we already hold that this is about */
  about: { id: string; title: string } | null;
  stage: Stage;
  sorted: { as: Sorted; why: string } | null;
  number: string | null;
  file: SavedFile | null;
  /** what the officer must know about this document */
  warnings: readonly string[];
  /** the last failure. The helper tries again at the next check */
  problem: { text: string; at: string; tries: number } | null;
  draft: { at: string; by: string; note: string | null; rejected: readonly { title: string; quote: string; why: string }[] } | null;
  proposals: readonly Proposal[];
  history: readonly Decision[];
  /** the stage before the officer closed it, for Undo */
  closedFrom: Stage | null;
}

/* ── what is live ────────────────────────────────────────────────────── */

export type ApprovedProposal = Pick<Proposal, "id" | "does" | "next" | "check"> & { old: string | null; approvedOn: ISODate };

/** One document with its approved duties, as saved in approved-rules.json. */
export interface ApprovedDocument {
  id: string;
  title: string;
  url: string;
  /** the day it was issued, or found when it has no date */
  date: ISODate;
  number: string | null;
  sha256: string;
  readOn: ISODate;
  proposals: readonly ApprovedProposal[];
}

/* ── what the page gets from the helper ──────────────────────────────── */

/** A document as a list showed it. */
export interface Seen { id: string; title: string; url: string; date: ISODate | null; seenIn: string }

export interface SourceCheck { name: string; ok: boolean; text: string }

export interface HelperView {
  /** what the helper is doing now, or null */
  busy: string | null;
  lastCheck: string | null;
  nextCheck: string | null;
  sources: readonly SourceCheck[];
  ai: string;
  /** official sources that the helper does not look at */
  notWatched: readonly string[];
  items: readonly WatchItem[];
  /** documents that we held already, and what is in them for the firm */
  already: readonly (Seen & { result: string })[];
  /** listed before the first check, so not sorted again */
  before: { count: number; day: ISODate } | null;
  /** the test replay: its name, its own list, and the duties we checked by hand */
  replay: {
    name: string; busy: string | null; items: readonly WatchItem[]; ours: readonly OldDuty[];
    /** when the run that is shown was recorded, or null for a live one */
    recordedAt: string | null;
    hasRecording: boolean;
    /** in the demo, an approval goes to the calendar of the demo */
    toDemo: boolean;
  } | null;
}

/** `test` is set for the test replay, which has its own records. */
export type Action = { test?: boolean } & (
  | { do: "approve" | "reject" | "undo"; item: string; proposal: string; rev: number; by: string; why: string }
  | { do: "edit"; item: string; proposal: string; rev: number; by: string; why: string; next: DutyDraft }
  /** for a whole document: draft it, close it, take that back, or try again */
  | { do: "draft" | "close" | "reopen" | "retry"; item: string; by: string; why: string });
