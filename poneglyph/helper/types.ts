/* The local helper: its settings and its own records. */
import type { SourceId } from "@/lib/compliance-calendar/sources";
import type { ISODate } from "@/lib/compliance-calendar/types";
import type { Limit } from "@/lib/rule-watch/draft";
import type { SortSettings } from "@/lib/rule-watch/sort";
import type { OldDuty, Seen, SourceCheck, WatchItem } from "@/lib/rule-watch/types";

export interface AiSettings {
  name: string;
  command: string;
  /** "{instructions}" is replaced. The document goes in on standard input */
  args: string[];
  env: Record<string, string>;
  timeoutMinutes: number;
  lettersPerPart: number;
}

export interface Settings {
  page: string;
  port: number;
  checkEveryMinutes: number;
  /** on the first check, older documents are taken as already known */
  lookBackDays: number;
  timeoutSeconds: number;
  /** waits before another try, when a connection was dropped */
  retryPausesMs: number[];
  largestFileMB: number;
  userAgent: string;
  officialHosts: string[];
  feed: { name: string; url: string };
  /** "files": a list that links to files with a title and a date, not to pages */
  lists: { name: string; url: string; files?: boolean }[];
  /** official sources that nobody looks at here. The page says so */
  notWatched: string[];
  sort: SortSettings;
  /** the document for the test replay, by its id in the calendar */
  replay: { name: string; document: string };
  ai: AiSettings;
}

/** What a held document looked like when we last read it. */
export interface Fingerprint {
  id: string;
  /** the address of the file itself */
  file: string;
  modified: string | null;
  bytes: number;
  sha256: string;
  textSha256: string;
  checkedOn: ISODate;
}

/** A document in the calendar's list, with what depends on it. */
export interface Held {
  id: string;
  /** its name in the calendar's sources, when a duty uses it */
  source: SourceId | null;
  title: string;
  number: string | null;
  date: ISODate | null;
  link: string;
  mustRead: boolean;
  /** what we found when we read it */
  result: string;
  /** "main": this document is the first source of the duty */
  duties: { id: string; title: string; quotes: string[]; main: boolean }[];
}

/** What the helper takes from the calendar, with the approved rules in it. */
export interface CalendarFacts {
  lastChecked: ISODate;
  held: Held[];
  /** names of rules for all firms, such as "(Intermediaries)" */
  shared: string[];
  duties: OldDuty[];
  limits: Limit[];
}

export interface State {
  items: WatchItem[];
  /** listed on the sites, and held before the helper saw them */
  already: Seen[];
  /** listed before the first check, and the lists that have been read since then */
  before: { ids: string[]; day: ISODate; lists?: string[] } | null;
  lastCheck: string | null;
  /** the last check at which every list opened */
  lastGood: string | null;
  sources: SourceCheck[];
  /** newer fingerprints than those in held-files.json */
  held: Record<string, Fingerprint>;
}
