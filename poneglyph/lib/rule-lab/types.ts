/* Rule Lab: shared types. No rule, number or date here. */
import type { FactId } from "@/lib/compliance-calendar/facts";
import type { ISODate, SourceRef } from "@/lib/compliance-calendar/types";
import type { FieldId } from "./fields";

export type { FieldId };

/** The only four results, the most serious first. "No breach" is about these
    checks and nothing else. */
export const VERDICTS = [
  "Breach",
  "Cannot decide (information missing)",
  "Needs officer decision",
  "No breach found in these checks",
] as const;
export type Verdict = (typeof VERDICTS)[number];

/** What is known about one case. A blank or impossible answer counts as missing. */
export type CaseFacts = Partial<Record<FieldId, string | number>>;

/* ── conditions, written as data ─────────────────────────────────────── */

/** An amount: an answer, a number from facts.ts, or worked out from those. */
export type Num =
  | FieldId
  | { fact: FactId }
  | { percent: Num; of: Num }
  | { times: { fact: FactId }; of: Num }
  | { sum: readonly Num[] }
  | { minus: readonly [Num, Num] };

/** A day: an answer, a date from facts.ts, or a deadline from the calendar. */
export type Day =
  | FieldId
  | { fact: FactId }
  /** the calendar duty's deadline, counted from this day. "earliest" uses the
      earlier of two readings; without it, the duty's own rule */
  | { due: string; from: FieldId; earliest?: true }
  /** the first deadline of a repeating duty after this day */
  | { next: string; after: FieldId };

export type Cond =
  | { field: FieldId; is: string | readonly string[] }
  | { less: readonly [Num, Num] }
  | { more: readonly [Num, Num] }
  | { before: readonly [Day, Day] }
  | { after: readonly [Day, Day] }
  | { all: readonly Cond[] }
  | { any: readonly Cond[] }
  | { not: Cond };

/* ── rules ───────────────────────────────────────────────────────────── */

/** A source counts from `from` and up to the day before `until`. */
export type LabSource = SourceRef & { quote: string; from?: FactId; until?: FactId };

export interface Exception {
  when: Cond;
  why: string;
  source: LabSource;
  /** when another source has no such exception, this question asks which one
      counts, and `against` names the rule from that source */
  question?: number;
  against?: string;
}

export type Subject =
  | "minimum" | "old-minimum" | "withdrawal"
  | "agreement" | "contents" | "fee"
  | "consent" | "limits" | "prim"
  | "change-filing" | "yearly-document" | "liquid" | "held-limits" | "passive-limits"
  | "performance-fee" | "exit-charge" | "own-charges" | "client-money" | "permission"
  | AifSubject;
/** Only for a firm that runs an AIF. */
export type AifSubject = "aif-investor" | "aif-holding" | "aif-own-group" | "aif-exposure-limit";
export const forAif = (r: { subject: Subject }): boolean => r.subject.startsWith("aif-");

export interface LabRule {
  id: string;
  subject: Subject;
  name: string;
  /** the rule in plain words */
  says: string;
  /** what would put it right */
  fix: string;
  /** the calendar duty it belongs to: who it is for, steps and start date */
  duty: string;
  /** "guidance" can never give a breach, only a question for the officer */
  strength: "rule" | "guidance";
  /** for guidance: the question it raises */
  question?: number;
  from?: FactId;
  until?: FactId;
  /** first and last day, when no fact names them: a rule changed on the New
      rules page, or one that starts the day after a date in facts.ts */
  startsOn?: ISODate;
  endsOn?: ISODate;
  /** why this rule has no automatic check. The officer decides */
  noCheck?: string;
  sources: readonly LabSource[];
  /** what the rule is about. If this is false, the rule is left out */
  about?: Cond;
  exceptions?: readonly Exception[];
  broken: Cond;
  /** cases the words leave open */
  unclear?: readonly { when: Cond; question: number }[];
  /** cases that get extra time after the start, and the duty that says how long */
  extraTime?: { when?: Cond; duty: string };
}

/* ── results ─────────────────────────────────────────────────────────── */

export interface NumberUsed { label: string; text: string }

export interface RuleResult {
  rule: LabRule;
  verdict: Verdict;
  /** the exception that applies, so the rule does not */
  exempt: Exception | null;
  /** one or two sentences: why this result */
  why: string;
  missing: readonly FieldId[];
  numbers: readonly NumberUsed[];
  question: number | null;
  sources: readonly LabSource[];
}

export interface CheckResult {
  /** null when no rule covers this */
  verdict: Verdict | null;
  results: readonly RuleResult[];
  /** the missing answers, by name */
  missing: readonly string[];
  /** numbers in open-questions.ts */
  questions: readonly number[];
  on: ISODate;
}
