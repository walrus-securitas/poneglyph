/* Rule Replay: tries each past case on the old rules and on the new ones.
   The old rules are those in force on the last day before the 2026 Regulations
   start, the new ones those in force on their first day. Old cases are tried as
   if the new rule had already applied, with any extra time over. */
import { addCalendarDays } from "@/lib/compliance-calendar/dates";
import { datesFor, formatDate } from "@/lib/compliance-calendar/engine";
import { EXCHANGE_DAYS } from "@/lib/compliance-calendar/holidays";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { LATEST_DATE } from "@/lib/compliance-calendar/settings";
import type { CalendarItem, ISODate, Step } from "@/lib/compliance-calendar/types";
import { check, dayOf, evaluate, factDate, itemOf } from "./check";
import { FIELDS } from "./fields";
import { APPROVED_RULES, RULES_NOW, type ApprovedRule } from "./approved";
import { AIF_CASES, AIF_TOPICS } from "./aif";
import { SAMPLE_CASES, TOPICS, type ChangeDay, type SampleCase, type Topic } from "./sample-cases";
import type { CheckResult, Cond, Day, FieldId, LabRule, RuleResult } from "./types";

export const NEW_RULES_START: ISODate = factDate("regs-2026-start");
export const OLD_RULES_END: ISODate = addCalendarDays(NEW_RULES_START, -1);

/* on the same day, the first of these comes first */
const KINDS = ["What happened", "Old rule", "New rule", "Older circular", "Next"] as const;

export interface TimelineEntry {
  date: ISODate;
  kind: (typeof KINDS)[number];
  text: string;
}

export interface Replay {
  case: SampleCase;
  old: CheckResult;
  new: CheckResult;
  /** the result differs. A new rule that finds no breach is not a change */
  changed: boolean;
  reason: string;
  timeline: readonly TimelineEntry[];
}

const cal = EXCHANGE_DAYS;

/* ── deadlines inside a rule ─────────────────────────────────────────── */

type Deadline = Extract<Day, { due: string } | { next: string }>;

function deadlinesIn(c: Cond): Deadline[] {
  if ("not" in c) return deadlinesIn(c.not);
  if ("all" in c) return c.all.flatMap(deadlinesIn);
  if ("any" in c) return c.any.flatMap(deadlinesIn);
  const days: readonly unknown[] = "before" in c ? c.before : "after" in c ? c.after : [];
  return days.filter((d): d is Deadline => typeof d === "object" && d !== null && ("due" in d || "next" in d));
}

/** The last day of a duty that gives extra time: the earlier way to count it. */
export const lastDayOf = (duty: string): ISODate => {
  const item = itemOf(duty);
  return datesFor(item, item.startsOn!, LATEST_DATE, cal)[0].due;
};

/* ── one case ────────────────────────────────────────────────────────── */

const decisive = (r: CheckResult): RuleResult => r.results.find((x) => x.verdict === r.verdict)!;

const sideText = (r: CheckResult) => {
  const d = decisive(r);
  return d.exempt || d.verdict === "Needs officer decision" ? `${d.rule.says} ${d.why}` : d.rule.says;
};

function reasonFor(old: CheckResult, now: CheckResult, changed: boolean): string {
  if (!now.verdict) return "The new rules have no such rule.";
  if (!old.verdict) return `This rule is new. ${sideText(now)}`;
  if (!changed) return sideText(now);
  return `Before: ${sideText(old)} Now: ${sideText(now)}`;
}

const REGULATIONS_START: ChangeDay = { date: NEW_RULES_START, text: "The 2026 Regulations start" };

function timelineFor(c: SampleCase, old: CheckResult, now: CheckResult, change: ChangeDay): TimelineEntry[] {
  const out: TimelineEntry[] = (c.events ?? []).map((e) => ({ date: e.date, kind: "What happened", text: e.text }));
  for (const [field, value] of Object.entries(c.facts) as [FieldId, string | number][]) {
    if (FIELDS[field].kind === "date") out.push({ date: String(value), kind: "What happened", text: FIELDS[field].label.replace(/ on$/, "") });
  }
  for (const [side, kind] of [[old, "Old rule"], [now, "New rule"]] as const) {
    const seen = new Set<string>();
    for (const { rule } of side.results) {
      for (const d of [rule.broken, ...(rule.unclear ?? []).map((u) => u.when)].flatMap(deadlinesIn)) {
        const found = dayOf(d, c.facts, cal).value;
        const day = found?.date;
        if (!found || !day || seen.has(day)) continue;
        seen.add(day);
        const later = found.latest === day ? "" : `, or ${formatDate(found.latest)} without the stock exchange holidays`;
        out.push("earliest" in d ? { date: day, kind: "Older circular", text: `Last day, if this circular still counts${later}` } : { date: day, kind, text: `Last day${later}` });
      }
    }
  }
  out.push({ date: change.date, kind: "Next", text: change.text });
  for (const { rule } of now.results) {
    const x = rule.extraTime;
    if (x && (!x.when || evaluate(x.when, c.facts, cal).value)) out.push({ date: lastDayOf(x.duty), kind: "Next", text: "Last day of the extra time" });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
}

export function replay(c: SampleCase, rules: readonly LabRule[] = RULES_NOW, change = REGULATIONS_START): Replay {
  const mine = rules.filter((r) => c.subjects.includes(r.subject));
  const old = check(mine, c.facts, addCalendarDays(change.date, -1), cal);
  const now = check(mine, c.facts, change.date, cal);
  const changed = old.verdict !== now.verdict && !(old.verdict === null && now.verdict === "No breach found in these checks");
  return { case: c, old, new: now, changed, reason: reasonFor(old, now, changed), timeline: timelineFor(c, old, now, change) };
}

export const replayAll = (rules: readonly LabRule[] = RULES_NOW): Replay[] => SAMPLE_CASES.map((c) => replay(c, rules));

/* ── one topic ───────────────────────────────────────────────────────── */

export interface ReplayTopic extends Topic {
  replays: readonly Replay[];
  startsOn: ISODate;
  /** last day for firms and clients that get extra time */
  extraTimeEnds: ISODate | null;
  who: string;
  /** the old and the new rule, from the calendar */
  changes: readonly NonNullable<CalendarItem["change"]>[];
  steps: readonly Step[];
}

const replaysOf = (t: Topic, rules: readonly LabRule[]) => [...SAMPLE_CASES, ...AIF_CASES].filter((c) => c.topic === t.id).map((c) => replay(c, rules, t.change));

/** For a firm that runs an AIF. */
export const replayAifTopics = () => replayTopics(RULES_NOW, AIF_TOPICS);

export function replayTopics(rules: readonly LabRule[] = RULES_NOW, topics: readonly Topic[] = TOPICS): ReplayTopic[] {
  return topics.map((t) => {
    const items = t.duties.map(itemOf);
    const replays = replaysOf(t, rules);
    const extra = replays.flatMap((r) => r.new.results.map((x) => x.rule.extraTime?.duty)).find(Boolean);
    return {
      ...t,
      replays,
      startsOn: t.change?.date ?? NEW_RULES_START,
      extraTimeEnds: extra ? lastDayOf(extra) : null,
      who: [...new Set(items.map((i) => i.appliesTo.who))].join(". "),
      changes: items.flatMap((i) => (i.change ? [i.change] : [])),
      steps: items.flatMap((i) => i.steps),
    };
  });
}

/** Duties that change with the 2026 Regulations but have no sample case here. */
export function notReplayed(): CalendarItem[] {
  const used = new Set([...TOPICS.flatMap((t) => t.duties), ...SAMPLE_CASES.flatMap((c) => RULES_NOW.filter((r) => c.subjects.includes(r.subject)).map((r) => r.duty))]);
  return ALL_ITEMS.filter((i) => i.change && i.startsOn && i.startsOn >= NEW_RULES_START && !used.has(i.id));
}

/* ── rules approved on the New Rules page ────────────────────────────── */

export interface ApprovedReplay { rule: ApprovedRule; replays: readonly Replay[] }

/** Each approved rule with the past cases it can be tried on. None when it has no automatic check. */
export function replayApproved(approved: readonly ApprovedRule[] = APPROVED_RULES, rules: readonly LabRule[] = RULES_NOW): ApprovedReplay[] {
  return approved.map((rule) => {
    const subjects = rule.updated.map((r) => r.subject);
    const cases = SAMPLE_CASES.filter((c) => c.subjects.some((s) => subjects.includes(s)));
    return { rule, replays: cases.map((c) => replay(c, rules, { date: rule.startsOn, text: "The approved rule starts" })) };
  });
}
