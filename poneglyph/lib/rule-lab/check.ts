/* Rule Lab: checks one case against the rules. Pure functions: the same case,
   day and holiday list always give the same result.

   Every condition is yes, no or not known. A blank answer makes it not known,
   and a result of "No breach" is only given when nothing is missing. */
import { deadlineAfter, datesFor, addMonths, formatDate, type Due, type EventDue } from "@/lib/compliance-calendar/engine";
import { isValidDate } from "@/lib/compliance-calendar/dates";
import { FACTS, type FactId } from "@/lib/compliance-calendar/facts";
import { HOLIDAY_QUESTION } from "@/lib/compliance-calendar/holidays";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { sayMoney } from "@/lib/compliance-calendar/prepare";
import { LIST_MONTHS } from "@/lib/compliance-calendar/settings";
import { SOURCES } from "@/lib/compliance-calendar/sources";
import type { CalendarItem, Fact, ISODate, WorkingCalendar } from "@/lib/compliance-calendar/types";
import { FIELDS } from "./fields";
import { VERDICTS, type CaseFacts, type CheckResult, type Cond, type Day, type Exception, type FieldId, type LabRule, type LabSource, type Num, type NumberUsed, type RuleResult, type Verdict } from "./types";

const HOLIDAYS: FieldId = "holiday-list";
const WHOSE_HOLIDAYS: FieldId = "whose-holidays";

/* ── answers and numbers ─────────────────────────────────────────────── */

/** The answer, or null when it is blank or cannot be right. */
export function answer(facts: CaseFacts, field: FieldId): string | number | null {
  const v = facts[field];
  const f = FIELDS[field];
  if (v === undefined || v === "") return null;
  if (f.kind === "choice") return f.options?.some((o) => o.value === v) ? v : null;
  if (f.kind === "date") return typeof v === "string" && isValidDate(v) ? v : null;
  return typeof v === "number" && Number.isFinite(v) && v >= (f.positive ? 1 : 0) && v <= (f.max ?? Infinity) ? v : null;
}

const factValue = (id: FactId) => (FACTS[id] as Fact).value;

export function factNumber(id: FactId): number {
  const v = factValue(id);
  if (v.kind === "money") return v.rupees;
  if (v.kind === "percent") return v.percent;
  if (v.kind === "count") return v.count;
  throw new Error(`${id} is not an amount`);
}

export function factDate(id: FactId): ISODate {
  const v = factValue(id);
  if (v.kind !== "date") throw new Error(`${id} is not a date`);
  return v.date;
}

interface Known<T> { value: T | null; missing: FieldId[] }
const known = <T>(value: T): Known<T> => ({ value, missing: [] });
const unknown = (missing: FieldId[]): Known<never> => ({ value: null, missing });

function amount(n: Num, facts: CaseFacts): Known<number> {
  if (typeof n === "string") {
    const v = answer(facts, n);
    return typeof v === "number" ? known(v) : unknown([n]);
  }
  if ("fact" in n) return known(factNumber(n.fact));
  const [parts, sum] =
    "sum" in n ? [n.sum, (v: number[]) => v.reduce((a, b) => a + b, 0)]
    : "minus" in n ? [n.minus, ([a, b]: number[]) => a - b]
    : "times" in n ? [[n.times, n.of], ([a, b]: number[]) => a * b]
    : [[n.percent, n.of], ([a, b]: number[]) => (a * b) / 100];
  const values = parts.map((p) => amount(p, facts));
  const missing = values.flatMap((v) => v.missing);
  return missing.length ? unknown(missing) : known((sum as (v: number[]) => number)(values.map((v) => v.value!)));
}

/* ── days ────────────────────────────────────────────────────────────── */

export const itemOf = (id: string): CalendarItem => {
  const item = ALL_ITEMS.find((i) => i.id === id);
  if (!item) throw new Error(`No duty is called ${id}`);
  return item;
};

/** The duty as if it had always been in force, so an old case can be tried on it. */
const always = (id: string, bothReadings = false): CalendarItem => {
  const { otherReading: o, ...item } = itemOf(id);
  return { ...item, startsOn: null, endsOn: undefined, ...(bothReadings && o ? { otherReading: { ...o, from: undefined } } : {}) };
};

/** latest: the same day if stock exchange holidays are left out of the count.
    `firm: false` means holidays were not checked, so the real day may be later. */
type DayFound = { date: ISODate; latest: ISODate; firm: boolean };
const sure = (date: ISODate): DayFound => ({ date, latest: date, firm: true });
const found = (d: Due): DayFound => ({ date: d.due, latest: d.holidays?.due ?? d.due, firm: d.holidaysChecked !== false });

export function dayOf(d: Day, facts: CaseFacts, cal: WorkingCalendar | null): Known<DayFound> {
  if (typeof d === "string") {
    const v = answer(facts, d);
    return typeof v === "string" ? known(sure(v)) : unknown([d]);
  }
  if ("fact" in d) return known(sure(factDate(d.fact)));
  const start = dayOf("due" in d ? d.from : d.after, facts, cal);
  if (!start.value) return unknown(start.missing);
  if ("next" in d) {
    const e = datesFor(always(d.next), start.value.date, addMonths(start.value.date, LIST_MONTHS), cal)[0];
    if (!e) throw new Error(`${d.next} has no deadline within a year`);
    return known(found(e));
  }
  const due: EventDue = deadlineAfter(always(d.due, d.earliest), start.value.date, cal);
  if (due.kind !== "date") throw new Error(`${d.due} has no date`);
  return known(found(due));
}

/* ── yes, no or not known ────────────────────────────────────────────── */

export function evaluate(c: Cond, facts: CaseFacts, cal: WorkingCalendar | null): Known<boolean> {
  if ("field" in c) {
    const v = answer(facts, c.field);
    return v === null ? unknown([c.field]) : known(([] as readonly string[]).concat(c.is).includes(String(v)));
  }
  if ("not" in c) {
    const r = evaluate(c.not, facts, cal);
    return r.value === null ? r : known(!r.value);
  }
  if ("all" in c || "any" in c) {
    const decides = "any" in c;
    const parts = (decides ? c.any : c.all).map((x) => evaluate(x, facts, cal));
    if (parts.some((p) => p.value === decides)) return known(decides);
    const missing = parts.flatMap((p) => p.missing);
    return missing.length ? unknown(missing) : known(!decides);
  }
  if ("less" in c || "more" in c) {
    const [a, b] = ("less" in c ? c.less : c.more).map((n) => amount(n, facts));
    if (a.value === null || b.value === null) return unknown([...a.missing, ...b.missing]);
    return known("less" in c ? a.value < b.value : a.value > b.value);
  }
  const [a, b] = ("before" in c ? c.before : c.after).map((d) => dayOf(d, facts, cal));
  if (!a.value || !b.value) return unknown([...a.missing, ...b.missing]);
  const compare = (x: ISODate, y: ISODate) => ("before" in c ? x < y : x > y);
  const true_ = compare(a.value.date, b.value.date);
  /* no source says whose holidays count. If that decides it, the officer does */
  if (compare(a.value.latest, b.value.latest) !== true_) return unknown([WHOSE_HOLIDAYS]);
  /* a deadline that may move later cannot prove that something was late, or on time before it */
  const mayFlip = "before" in c ? !b.value.firm && !true_ : !b.value.firm && true_;
  return mayFlip ? unknown([HOLIDAYS]) : known(true_);
}

/* ── what a rule asks ────────────────────────────────────────────────── */

type Leaf = { field?: FieldId; num?: Num; day?: Day };

function leaves(c: Cond): Leaf[] {
  if ("field" in c) return [{ field: c.field }];
  if ("not" in c) return leaves(c.not);
  if ("all" in c) return c.all.flatMap(leaves);
  if ("any" in c) return c.any.flatMap(leaves);
  if ("less" in c || "more" in c) return ("less" in c ? c.less : c.more).map((num) => ({ num }));
  return ("before" in c ? c.before : c.after).map((day) => ({ day }));
}

function fieldsOfNum(n: Num): FieldId[] {
  if (typeof n === "string") return [n];
  if ("fact" in n) return [];
  return ("sum" in n ? n.sum : "minus" in n ? n.minus : "times" in n ? [n.of] : [n.percent, n.of]).flatMap(fieldsOfNum);
}

const fieldsOfDay = (d: Day): FieldId[] => (typeof d === "string" ? [d] : "due" in d ? [d.from] : "next" in d ? [d.after] : []);

const fieldsOf = (c: Cond): FieldId[] =>
  leaves(c).flatMap((l) => (l.field ? [l.field] : l.num !== undefined ? fieldsOfNum(l.num) : fieldsOfDay(l.day!)));

const conditions = (r: LabRule): Cond[] => [
  ...(r.about ? [r.about] : []), ...(r.exceptions ?? []).map((e) => e.when), r.broken, ...(r.unclear ?? []).map((u) => u.when),
];

/** Every question this rule may ask. */
export const fieldsIn = (r: LabRule): FieldId[] => [...new Set(conditions(r).flatMap(fieldsOf))];

/** Does this question matter for this case? Unless it surely does not, it does. */
export const asked = (field: FieldId, facts: CaseFacts, cal: WorkingCalendar | null): boolean => {
  const ask = FIELDS[field].ask;
  return !ask || evaluate(ask, facts, cal).value !== false;
};

/* ── the numbers used ────────────────────────────────────────────────── */

const isPercent = (n: Num): boolean => (typeof n === "string" ? FIELDS[n].kind === "percent" : "fact" in n && factValue(n.fact).kind === "percent");
const say = (n: Num, value: number) => (isPercent(n) ? `${value}%` : sayMoney(value));

function label(n: Num): string {
  if (typeof n === "string") return FIELDS[n].label;
  if ("fact" in n) {
    const s = FACTS[n.fact].source;
    return `Limit in ${/^\d/.test(SOURCES[s.doc].shortName) || /^Master/.test(SOURCES[s.doc].shortName) ? "the " : ""}${SOURCES[s.doc].shortName}, ${s.paragraph}`;
  }
  if ("percent" in n) {
    const of = typeof n.of === "string" ? FIELDS[n.of].label : "the minimum net worth";
    return `Limit: ${typeof n.percent === "string" ? FIELDS[n.percent].label : `${factNumber((n.percent as { fact: FactId }).fact)}%`} of ${of.charAt(0).toLowerCase()}${of.slice(1)}`;
  }
  if ("times" in n) return `Limit: ${factNumber(n.times.fact)} times ${label(n.of).charAt(0).toLowerCase()}${label(n.of).slice(1)}`;
  return "sum" in n ? n.sum.map(label).join(" + ") : n.minus.map(label).join(" minus ");
}

function numbersIn(conds: readonly Cond[], facts: CaseFacts, cal: WorkingCalendar | null): NumberUsed[] {
  const out = new Map<string, string>();
  for (const l of conds.flatMap(leaves)) {
    if (l.num !== undefined) {
      const v = amount(l.num, facts);
      if (v.value !== null) out.set(label(l.num), say(l.num, v.value));
    } else if (l.day !== undefined && typeof l.day === "string") {
      const v = answer(facts, l.day);
      if (v !== null) out.set(FIELDS[l.day].label, formatDate(String(v)));
    } else if (l.day !== undefined && typeof l.day === "object" && !("fact" in l.day)) {
      const v = dayOf(l.day, facts, cal);
      const name = "earliest" in l.day ? "Last day, by the shorter period" : "Last day";
      if (v.value) out.set(name, formatDate(v.value.date));
      if (v.value && v.value.latest !== v.value.date) out.set(`${name}, without the stock exchange holidays`, formatDate(v.value.latest));
    }
  }
  return [...out].map(([label, text]) => ({ label, text }));
}

/* ── one rule ────────────────────────────────────────────────────────── */

type InForce = { from?: FactId; until?: FactId; startsOn?: ISODate; endsOn?: ISODate };
const inForce = (x: InForce, on: ISODate) =>
  (!x.from || on >= factDate(x.from)) && (!x.until || on < factDate(x.until)) && (!x.startsOn || on >= x.startsOn) && (!x.endsOn || on <= x.endsOn);

export const rulesOn = (rules: readonly LabRule[], on: ISODate) => rules.filter((r) => inForce(r, on));

const GUIDANCE_ONLY = "Only SEBI's questions and answers speak of this. They are guidance, not a rule.";
const UNCLEAR = "The sources leave this open.";
const DEPENDS_ON_HOLIDAYS = "It is on time only if stock exchange holidays are not counted as working days, and no source says whether they are.";

/** null: the rule is about something else. */
function checkRule(rule: LabRule, facts: CaseFacts, on: ISODate, cal: WorkingCalendar | null): RuleResult | null {
  const about = rule.about ? evaluate(rule.about, facts, cal) : known(true);
  if (about.value === false) return null;

  const exceptions: Exception[] = (rule.exceptions ?? []).filter((e) => inForce(e.source, on));
  const tried = exceptions.map((e) => ({ e, r: evaluate(e.when, facts, cal) }));
  const exempt = tried.find((t) => t.r.value === true)?.e ?? null;
  const broken = evaluate(rule.broken, facts, cal);
  const unclear = (rule.unclear ?? []).map((u) => ({ u, r: evaluate(u.when, facts, cal) }));
  const open = unclear.find((x) => x.r.value === true)?.u ?? null;
  const notSure = [...about.missing, ...tried.flatMap((t) => t.r.missing)];
  /* everything the rule asks and that matters here, answered or not */
  const blank = fieldsIn({ ...rule, exceptions }).filter((f) => answer(facts, f) === null && asked(f, facts, cal));

  const result = (verdict: Verdict, why: string, question: number | null = null, missing: readonly FieldId[] = []): RuleResult => ({
    rule, verdict, why, question, missing: [...new Set(missing)], exempt,
    numbers: numbersIn([rule.broken, ...(rule.unclear ?? []).map((u) => u.when)], facts, cal),
    sources: [...rule.sources, ...(exempt ? [exempt.source] : [])].filter((s: LabSource) => inForce(s, on)),
  });
  if (rule.noCheck) return result("Needs officer decision", rule.noCheck);
  const cannot = (missing: readonly FieldId[]) => result("Cannot decide (information missing)", "Something this rule needs is missing.", null, missing);

  if (!exempt && broken.value === true && !notSure.length) {
    return rule.strength === "guidance" ? result("Needs officer decision", GUIDANCE_ONLY, rule.question!) : result("Breach", rule.says);
  }
  const missing = [...blank, ...(exempt ? [] : [...broken.missing, ...unclear.flatMap((x) => x.r.missing)])];
  if (missing.length && missing.every((f) => f === WHOSE_HOLIDAYS)) return result("Needs officer decision", DEPENDS_ON_HOLIDAYS, HOLIDAY_QUESTION);
  if (missing.length) return cannot(missing.filter((f) => f !== WHOSE_HOLIDAYS));
  if (exempt) return result("No breach found in these checks", exempt.why);
  if (open) return result("Needs officer decision", UNCLEAR, open.question);
  return result("No breach found in these checks", "This rule is met.");
}

/* ── all rules for one case ──────────────────────────────────────────── */

export const DISAGREE = "Two sources disagree. One bans it, the other leaves it out of the ban.";

/** When one source exempts the case and another does not, the officer decides. */
function settleConflicts(results: RuleResult[]): RuleResult[] {
  return results.map((r) => {
    if (r.verdict !== "Breach") return r;
    const other = results.find((x) => x.exempt?.question && x.exempt.against === r.rule.id);
    return other ? { ...r, verdict: "Needs officer decision", why: DISAGREE, question: other.exempt!.question!, sources: [...r.sources, ...other.sources] } : r;
  });
}

/** The most serious result, or null when no rule was checked. */
export const worst = (verdicts: readonly Verdict[]): Verdict | null => VERDICTS.find((v) => verdicts.includes(v)) ?? null;

export function check(rules: readonly LabRule[], facts: CaseFacts, on: ISODate, cal: WorkingCalendar | null): CheckResult {
  const results = settleConflicts(rulesOn(rules, on).flatMap((r) => checkRule(r, facts, on, cal) ?? []));
  return {
    verdict: worst(results.map((r) => r.verdict)),
    results: [...results].sort((a, b) => VERDICTS.indexOf(a.verdict) - VERDICTS.indexOf(b.verdict)),
    missing: [...new Set(results.flatMap((r) => r.missing.map((f) => FIELDS[f].label)))],
    questions: [...new Set(results.flatMap((r) => (r.question === null ? [] : [r.question])))],
    on,
  };
}
