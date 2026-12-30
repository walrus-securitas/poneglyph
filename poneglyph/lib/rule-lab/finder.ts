/* Loophole finder: tries every sequence of steps in searches.ts on the rules in
   rules.ts, with the same checker as the Stop button. It knows no finding. */
import { addCalendarDays } from "@/lib/compliance-calendar/dates";
import { EXCHANGE_DAYS } from "@/lib/compliance-calendar/holidays";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { OPEN_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import { sayAmount, sayMoney, unitOf } from "@/lib/compliance-calendar/prepare";
import type { CalendarItem, ISODate, Period } from "@/lib/compliance-calendar/types";
import { ACTIONS, type ActionId } from "./actions";
import { APPROVED_RULES, type ApprovedRule } from "./approved";
import { check, DISAGREE, factDate, fieldsIn, rulesOn } from "./check";
import { FIELDS } from "./fields";
import { NEW_RULES_START, OLD_RULES_END } from "./replay";
import { LAB_RULES } from "./rules";
import { AIF_SEARCHES, DATE_SEARCH, SEARCHES, type AnySearch, type Step } from "./searches";
import { tryAction } from "./stop";
import { forAif, type CaseFacts, type FieldId, type LabRule, type LabSource, type Subject } from "./types";

/* ── one search ──────────────────────────────────────────────────────── */

export interface ExampleStep { text: string; result: string }

export interface Finding {
  title: string;
  /** the steps that open the gap */
  steps: readonly string[];
  /** open questions that stand in the way; none: nothing we found stops it */
  questions: readonly number[];
  count: number;
  start: string;
  startSays: string;
  /** the shortest sequence, with the smallest amounts */
  example: readonly ExampleStep[];
  end: string;
  controls: readonly string[];
  intended: readonly string[];
  sources: readonly LabSource[];
}

export interface Closed { rule: LabRule; count: number }
export interface Found { tried: number; findings: readonly Finding[]; closed: readonly Closed[] }

export interface Options {
  rules?: readonly LabRule[];
  maxSteps?: number;
  /** only these starts */
  starts?: readonly string[];
  /** other amounts for a step, in units */
  amounts?: Readonly<Record<string, readonly number[]>>;
}

type Path = { state: unknown; start: AnySearch["starts"][number]; steps: readonly Step<unknown>[]; example: readonly ExampleStep[]; questions: readonly number[] };
const PASSED = "No breach found in these checks";
const within = <T>(small: readonly T[], big: readonly T[]) => small.every((x) => big.includes(x));
const unique = <T>(list: readonly T[]) => [...new Set(list)];

const inWords = (s: Step<unknown>) => s.says.replace(/ (for|of) \{amount\}/, "").replace("{amount}", "money");

/** The steps with a control open the gap; without any, the whole sequence does. */
function openedBy(steps: readonly Step<unknown>[]): string[] {
  const marked = steps.filter((s) => s.control);
  return unique((marked.length ? marked : steps).map((s) => s.id));
}

export function explore(search: AnySearch, on: ISODate, { rules = LAB_RULES, maxSteps = search.maxSteps, starts, amounts = {} }: Options = {}): Found {
  const closed = new Map<string, Closed>();
  const findings: Finding[] = [];
  const seen = new Map<string, { stops: readonly LabRule[]; questions: readonly number[] }>();
  let tried = 0;

  /* the same question to the same rules has the same answer, so ask it once */
  const ask = (what: { action: ActionId } | { subject: Subject }, facts: CaseFacts) => {
    const key = JSON.stringify([what, facts]);
    const known = seen.get(key);
    if (known) return known;
    const tryIt = "action" in what ? tryAction(what.action, facts, on, { rules }) : null;
    const r = tryIt ?? check(rules.filter((x) => "subject" in what && x.subject === what.subject), facts, on, EXCHANGE_DAYS);
    const gaps = [...r.missing, ...(tryIt?.problems ?? [])];
    if (gaps.length) throw new Error(`${search.id}: a search must leave nothing out: ${gaps.join()}`);
    const answer = { stops: r.results.filter((x) => x.verdict === "Breach").map((x) => x.rule), questions: r.questions };
    seen.set(key, answer);
    return answer;
  };
  const close = (stops: readonly LabRule[]) => {
    for (const rule of stops) closed.set(rule.id, { rule, count: (closed.get(rule.id)?.count ?? 0) + 1 });
  };

  let front: Path[] = search.starts
    .filter((s) => (!starts || starts.includes(s.id)) && (!s.from || on >= factDate(s.from)))
    .map((start) => ({ state: start.state, start, steps: [], example: [], questions: [] }));

  /* one step longer each round, so the shortest sequences come first */
  for (let round = 0; round < maxSteps; round++) {
    const next: Path[] = [];
    for (const path of front) {
      const unit = search.unit?.(path.state) ?? 0;
      for (const step of search.steps) {
        for (const times of step.amounts ? (amounts[step.id] ?? step.amounts) : [0]) {
          const amount = times * unit;
          if (!step.possible(path.state, amount)) continue;
          tried++;
          const asked = step.asks ? ask("action" in step.asks ? { action: step.asks.action } : { subject: step.asks.subject }, step.asks.facts(path.state, amount)) : { stops: [], questions: [] };
          if (asked.stops.length) { close(asked.stops); continue; }
          const state = step.after(path.state, amount);
          const standing = search.standing ? ask({ subject: search.standing.subject }, search.standing.facts(state)) : { stops: [], questions: [] };
          if (standing.stops.length) { close(standing.stops); continue; }
          const met = step.meets?.(state) ?? null;
          const here = unique([...asked.questions, ...standing.questions, ...(met === null ? [] : [met])]);
          const now: Path = {
            state, start: path.start, steps: [...path.steps, step],
            example: [...path.example, { text: step.says.replace("{amount}", sayMoney(amount)), result: here.length ? `Needs officer decision (question ${here.join(", ")})` : step.asks ? PASSED : "No rule here speaks of this step" }],
            questions: unique([...path.questions, ...here]),
          };
          if (search.missed(state)) record(now); else next.push(now);
        }
      }
    }
    front = next;
  }

  /* a longer sequence with the same gap in it is counted, not shown again */
  function record(p: Path) {
    const steps = openedBy(p.steps);
    const same = findings.find((f) => within(f.steps, steps) && within(f.questions, p.questions));
    if (same) { same.count++; return; }
    const marked = search.steps.filter((s) => steps.includes(s.id));
    const e = search.ends(p.state);
    findings.push({
      title: marked.map(inWords).join(". "), steps, questions: [...p.questions].sort((a, b) => a - b), count: 1, start: p.start.id, startSays: p.start.says, example: p.example,
      end: `${e.says} ${sayMoney(e.rupees)}${e.of ? ` of ${sayMoney(e.of)}, or ${e.percent}%` : ""}.`,
      controls: unique(marked.flatMap((s) => s.control ?? [])), intended: unique(marked.flatMap((s) => s.intended ?? [])),
      sources: marked.flatMap((s) => s.sources ?? []),
    });
  }

  return { tried, findings, closed: [...closed.values()].sort((a, b) => b.count - a.count) };
}

/** The limits of a search, in words, for the page. */
export function limitsOf(search: AnySearch): string[] {
  return [
    `Up to ${search.maxSteps} steps in a row, in any order.`,
    `Starts: ${search.starts.map((s) => s.says).join("; ")}.`,
    `Steps: ${search.steps.map((s) => inWords(s) + (s.amounts ? ` (${s.amounts.join(", ")} units)` : "")).join("; ")}.`,
    ...(search.unitSays ? [`One unit is ${search.unitSays}.`] : []),
  ];
}

/* ── purchase dates that no rule covers ──────────────────────────────── */

export interface DateGap { from: ISODate; to: ISODate; question: number; rule: LabRule }

/** Allowed under the old rules, and the new ones do not say what applies. */
export function dateGaps(rules: readonly LabRule[] = LAB_RULES): DateGap[] {
  const mine = rules.filter((r) => r.subject === DATE_SEARCH.subject);
  const out: DateGap[] = [];
  let last = null as DateGap | null;
  for (let day: ISODate = DATE_SEARCH.since; day <= OLD_RULES_END; day = addCalendarDays(day, 1)) {
    const facts: CaseFacts = { ...DATE_SEARCH.facts, [DATE_SEARCH.field]: day };
    const open = check(mine, facts, NEW_RULES_START, EXCHANGE_DAYS).results.find((r) => r.question !== null);
    const allowed = check(mine, facts, OLD_RULES_END, EXCHANGE_DAYS).verdict === PASSED;
    if (!open || !allowed) { last = null; continue; }
    if (last?.question === open.question) last.to = day;
    else out.push((last = { from: day, to: day, question: open.question!, rule: open.rule }));
  }
  return out;
}

/* ── sources that disagree ───────────────────────────────────────────── */

export interface Conflict { question: number; rules: readonly LabRule[]; sources: readonly LabSource[]; when: string }
export interface TwoReadings { item: CalendarItem; first: string; second: string; basis: string }

/** Every combination of the choices for some fields. */
function* choices(fields: readonly FieldId[], base: CaseFacts): Generator<CaseFacts> {
  const [first, ...rest] = fields;
  if (!first) { yield base; return; }
  for (const o of FIELDS[first].options!) yield* choices(rest, { ...base, [first]: o.value });
}

/** The answers that every hit has in common, in words. */
function inCommon(hits: readonly CaseFacts[], fields: readonly FieldId[]): string {
  return fields.flatMap((f) => {
    const values = unique(hits.map((h) => h[f]));
    const { options = [], label } = FIELDS[f];
    return values.length < options.length ? [`${label.replace(/[?:]$/, "")}: ${options.filter((o) => values.includes(o.value)).map((o) => o.label).join(" or ")}`] : [];
  }).join(". ");
}

export function conflicts(rules: readonly LabRule[] = LAB_RULES): { between: Conflict[]; readings: TwoReadings[] } {
  const pairs = rules.flatMap((rule) => (rule.exceptions ?? []).flatMap((e) => rules.filter((r) => r.id === e.against).map((other) => ({ rule, other, question: e.question! }))));
  const between = pairs.flatMap(({ rule, other, question }) => {
    const fields = unique([...fieldsIn(rule), ...fieldsIn(other)]).filter((f) => FIELDS[f].kind === "choice");
    const hits: CaseFacts[] = [];
    const sources: LabSource[] = [];
    for (const on of [OLD_RULES_END, NEW_RULES_START]) {
      for (const facts of choices(fields, {})) {
        const r = check(rulesOn([rule, other], on), facts, on, EXCHANGE_DAYS).results.find((x) => x.why === DISAGREE);
        if (r) { hits.push(facts); sources.push(...r.sources); }
      }
    }
    if (!hits.length) return [];
    return [{
      question, rules: [other, rule], when: inCommon(hits, fields),
      sources: sources.filter((s, i) => sources.findIndex((x) => x.doc === s.doc && x.paragraph === s.paragraph && x.quote === s.quote) === i),
    }];
  });
  const say = (p: Period) => ("amount" in p && "unit" in p ? sayAmount(p.amount, unitOf(p)) : "no fixed period");
  const readings = ALL_ITEMS.flatMap((item) =>
    item.otherReading ? [{ item, first: say(item.period), second: say(item.otherReading.period), basis: item.otherReading.basis }] : []);
  return { between, readings };
}

/* ── what this search does not cover ─────────────────────────────────── */

/** An approved rule. `old` names the older rules that the search still uses in its place. */
export interface NotSearched { title: string; startsOn: ISODate; old: readonly string[] }

/** The search runs on the rules of rules.ts, never on those approved on the New
    rules page. Of rules.ts it only asks for the subjects that its steps name. */
export function notCovered(approved: readonly ApprovedRule[] = APPROVED_RULES, rules: readonly LabRule[] = LAB_RULES): { approved: NotSearched[]; rules: LabRule[] } {
  const subjects = new Set<Subject>([DATE_SEARCH.subject]);
  for (const s of [...SEARCHES, ...AIF_SEARCHES]) {
    if (s.standing) subjects.add(s.standing.subject);
    for (const { asks } of s.steps) for (const x of !asks ? [] : "action" in asks ? ACTIONS.find((a) => a.id === asks.action)!.subjects : [asks.subject]) subjects.add(x);
  }
  const searched = (r: LabRule) => subjects.has(r.subject);
  return {
    approved: approved.map((a) => ({ title: a.title, startsOn: a.startsOn, old: unique([...a.updated, ...a.stopped].filter(searched).map((r) => r.name)) })),
    rules: rules.filter((r) => !searched(r)),
  };
}

/* ── everything, for the page ────────────────────────────────────────── */

const isAifDuty = (i: CalendarItem) => i.appliesTo.decidedBy?.question === "runs-aif";
/** Asked only because of an AIF. */
const onlyForAif = (n: number) => {
  const by = ALL_ITEMS.filter((i) => i.openQuestions?.includes(n));
  return by.every(isAifDuty) && (by.length > 0 || ALL_ITEMS.some((i) => i.alsoFor?.openQuestion === n));
};
/** The open questions that are not shown above. */
export const unclearWords = (above: ReadonlySet<number>) => OPEN_QUESTIONS.filter((q) => !above.has(q.number) && !onlyForAif(q.number));

export interface FindingOnDates extends Finding { rulesOf: readonly ("old" | "new")[] }
export interface SearchResult { search: AnySearch; tried: number; findings: readonly FindingOnDates[]; closed: readonly Closed[] }

function bothDates(search: AnySearch): SearchResult {
  const runs = ([["old", OLD_RULES_END], ["new", NEW_RULES_START]] as const).map(([when, on]) => ({ when, f: explore(search, on) }));
  const findings = new Map<string, FindingOnDates>();
  const closed = new Map<string, Closed>();
  for (const { when, f } of runs) {
    for (const g of f.findings) {
      const key = `${g.steps.join()}/${g.questions.join()}`;
      const had = findings.get(key);
      findings.set(key, had ? { ...had, count: had.count + g.count, rulesOf: [...had.rulesOf, when] } : { ...g, rulesOf: [when] });
    }
    for (const c of f.closed) closed.set(c.rule.name, { rule: c.rule, count: (closed.get(c.rule.name)?.count ?? 0) + c.count });
  }
  return { search, tried: runs.reduce((n, r) => n + r.f.tried, 0), findings: [...findings.values()], closed: [...closed.values()] };
}

export function findAll() {
  const searches = SEARCHES.map(bothDates);
  const gaps = dateGaps();
  const c = conflicts();
  const above = new Set([...searches.flatMap((s) => s.findings.flatMap((g) => g.questions)), ...gaps.map((g) => g.question), ...c.between.map((x) => x.question), ...c.readings.flatMap((r) => r.item.openQuestions ?? [])]);
  return { searches, gaps, conflicts: c, unclear: unclearWords(above) };
}

/** For a firm that runs an AIF. These rules do not change with the 2026
    Regulations, so one date is enough. */
export function findForAif() {
  const searches = AIF_SEARCHES.map((search): SearchResult => {
    const f = explore(search, NEW_RULES_START);
    return { search, tried: f.tried, findings: f.findings.map((g) => ({ ...g, rulesOf: [] })), closed: f.closed };
  });
  const checked = new Set(LAB_RULES.filter(forAif).map((r) => r.duty));
  const duties = ALL_ITEMS.filter(isAifDuty);
  return { searches, unclear: OPEN_QUESTIONS.filter((q) => onlyForAif(q.number)), duties, unchecked: duties.filter((i) => !checked.has(i.id)) };
}

/** The same, as plain data. The page is built with it, so a phone does not
    have to run the search. The result only changes when the rules do. */
export function forPage() {
  const { searches, gaps, conflicts: c, unclear } = findAll();
  const aif = findForAif();
  const rule = (r: LabRule) => ({ id: r.id, name: r.name });
  const show = ({ search: s, tried, findings, closed }: SearchResult) => ({
    id: s.id, title: s.title, purpose: s.purpose, limits: limitsOf(s), notTried: s.notTried, related: s.related, tried, findings,
    closed: closed.map((x) => ({ ...rule(x.rule), count: x.count })),
  });
  const left = notCovered();
  return plain({
    notCovered: { approved: left.approved, rules: unique(left.rules.filter((r) => !forAif(r)).map((r) => r.name)) },
    searches: searches.map(show),
    aif: {
      searches: aif.searches.map(show), unclear: aif.unclear.map((q) => q.number), duties: aif.duties.length, unchecked: aif.unchecked.map((i) => i.title),
      notSearched: unique(left.rules.filter(forAif).map((r) => r.name)),
    },
    gaps: gaps.map((g) => ({ from: g.from, to: g.to, question: g.question, title: DATE_SEARCH.title, control: DATE_SEARCH.control, says: g.rule.says, sources: g.rule.sources })),
    between: c.between.map((x) => ({ ...x, rules: x.rules.map(rule) })),
    readings: c.readings.map(({ item, first, second, basis }) => ({ id: item.id, title: item.title, first, second, basis, sources: item.sources, questions: item.openQuestions ?? [] })),
    unclear: unclear.map((q) => q.number),
  });
}
const plain = <T>(x: T): T => JSON.parse(JSON.stringify(x));
export type PageFindings = ReturnType<typeof forPage>;
