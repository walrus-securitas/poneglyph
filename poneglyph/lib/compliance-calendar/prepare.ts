/* Compliance Calendar: turns the typed data into what the page shows. Words in
   {braces} are replaced with values from the data, so each number is typed once:
     {period} {other} {wait} {start} {end}   from the same duty
     {first due} {second due} {second covers} its first two dates
     {some-duty.period}                       from another duty
     {some-fact}                              from facts.ts
     {issued SOURCE-ID} {last checked} {kra sites checked}   from sources.ts
   After a colon: "day before" for a date, "number" for an amount without its
   unit, "adjective" for "3-year". An unknown name stops the build. */
import { addCalendarDays, isValidDate } from "./dates";
import { datesFor, formatDate } from "./engine";
import { FACTS } from "./facts";
import { KRA_SITES_CHECKED, LAST_CHECKED, SOURCES, type SourceId } from "./sources";
import { EXCHANGE_DAYS } from "./holidays";
import { LATEST_DATE } from "./settings";
import type { CalendarItem, FactValue, Facts, ISODate, LaterDeadline, Period, RawItem, RawPeriod } from "./types";

const CRORE = 10_000_000;
const LAKH = 100_000;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "7 working days", "1 month" */
export const sayAmount = (n: number, unit: string) => `${n} ${n === 1 ? unit.replace(/s$/, "") : unit}`;

/** The unit in the source's own word: "days" when it does not say which kind. */
export const unitOf = (p: { unit: string; plainDays?: true }) => (p.plainDays ? "days" : p.unit);

const nth = (n: number) => `${n}${["th", "st", "nd", "rd"][n > 10 && n < 14 ? 0 : n % 10] ?? "th"}`;

/* ── values ──────────────────────────────────────────────────────────── */

type Value = { text: string; date?: ISODate; number?: string };

const asDate = (date: ISODate): Value => ({ text: formatDate(date), date });
const asAmount = (n: number, unit: string): Value => ({ text: sayAmount(n, unit), number: String(n) });

function asMoney(rupees: number): Value {
  const [size, name] = rupees >= CRORE ? [CRORE, "crore"] : [LAKH, "lakh"];
  const number = (rupees / size).toLocaleString("en-IN");
  /* an amount that does not fit in short form is written out, never rounded */
  const exact = Math.round(Number(number.replaceAll(",", "")) * size) === rupees;
  return exact && rupees >= LAKH ? { text: `Rs ${number} ${name}`, number } : { text: `Rs ${rupees.toLocaleString("en-IN")}` };
}

export const sayMoney = (rupees: number) => asMoney(rupees).text;

function factValue(facts: Facts, id: string): Value {
  const v: FactValue = facts[id].value;
  switch (v.kind) {
    case "date": return asDate(v.date);
    case "day": return { text: `${v.day} ${MONTHS[v.month - 1]}` };
    case "period": return asAmount(v.amount, v.unit);
    case "money": return asMoney(v.rupees);
    case "percent": return { text: `${v.percent}%`, number: String(v.percent) };
    case "count": return { text: `${v.count} ${v.of}`, number: String(v.count) };
    case "share": {
      const [part, whole] = [facts[v.percent].value, facts[v.of].value];
      if (part.kind !== "percent" || whole.kind !== "money") throw new Error(`${id} needs a percentage and an amount`);
      return asMoney((whole.rupees * part.percent) / 100);
    }
  }
}

function periodValue(p: Period): Value {
  switch (p.kind) {
    case "after-period-end":
    case "after-event":
    case "after-date": return asAmount(p.amount, unitOf(p));
    case "day-of-next-month": return { text: `the ${nth(p.day)} of the next month` };
    case "after-financial-year":
    case "after-calendar-year": return { text: `${p.day} ${MONTHS[p.month - 1]}` };
    case "fixed-date": return asDate(p.date);
    default: throw new Error(`"${p.kind}" has no length to show`);
  }
}

function itemValue(item: CalendarItem, name: string): Value {
  const p = item.period;
  switch (name) {
    case "period": return periodValue(p);
    case "other": if (item.otherReading) return periodValue(item.otherReading.period); break;
    case "wait": if (p.kind === "after-event" && p.waitFirst) return asAmount(p.waitFirst.workingDays, "working days"); break;
    case "start": if (item.startsOn) return asDate(item.startsOn); break;
    case "end": if (item.endsOn) return asDate(item.endsOn); break;
    case "first due":
    case "second due":
    case "second covers": {
      const from = item.startsOn ?? (p.kind === "after-date" ? p.from : null);
      const entry = from && datesFor(item, from, LATEST_DATE, EXCHANGE_DAYS)[name === "first due" ? 0 : 1];
      if (entry) return name === "second covers" ? { text: entry.covers ?? "" } : asDate(entry.due);
    }
  }
  throw new Error(`${item.id} has no "${name}"`);
}

/* ── words in braces ─────────────────────────────────────────────────── */

export type Fill = (text: string, item?: CalendarItem) => string;

const ISSUED = "issued ";
/** "issued MC-2025": the date of that source */
const issuedOn = (name: string): ISODate | null =>
  (name.startsWith(ISSUED) && SOURCES[name.slice(ISSUED.length) as SourceId]?.issuedOn) || null;

/** Fills in every {name}. `items` need their dates, but not yet their texts. */
export function filler(items: readonly CalendarItem[], facts: Facts = FACTS): Fill {
  const byId = new Map(items.map((i) => [i.id, i]));
  const find = (name: string, item?: CalendarItem): Value => {
    if (Object.hasOwn(facts, name)) return factValue(facts, name);
    if (name === "last checked") return asDate(LAST_CHECKED);
    if (name === "kra sites checked") return asDate(KRA_SITES_CHECKED);
    const issued = issuedOn(name);
    if (issued) return asDate(issued);
    const [id, own] = name.split(".");
    const other = own ? byId.get(id) : item;
    if (other) return itemValue(other, own ?? name);
    throw new Error(`Nothing in the data is called "${name}"`);
  };
  return (text, item) =>
    text.replace(/\{([^{}:]+)(?::([^{}]+))?\}/g, (whole, name: string, form?: string) => {
      const v = find(name, item);
      if (!form) return v.text;
      if (form === "day before" && v.date) return formatDate(addCalendarDays(v.date, -1));
      if (form === "number" && v.number) return v.number;
      if (form === "adjective") return v.text.replace(/s$/, "").replaceAll(" ", "-");
      throw new Error(`Cannot write ${whole}`);
    });
}

/* these are a source's own words, names, or filled in later */
const LEAVE = new Set(["id", "quote", "doc", "href", "lastTime"]);

/** Fills in every text inside a piece of data. */
export function fillAll<T>(data: T, fill: (text: string) => string): T {
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return fill(v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, LEAVE.has(k) ? x : walk(x)]));
    return v;
  };
  return walk(data) as T;
}

/* ── dates and versions ──────────────────────────────────────────────── */

/** A date in the data is the name of a fact, "issued SOURCE-ID", or a plain date. */
function dateOf(facts: Facts, name: string): ISODate {
  const fact = Object.hasOwn(facts, name) ? facts[name].value : null;
  const date = fact?.kind === "date" ? fact.date : (issuedOn(name) ?? name);
  if (isValidDate(date)) return date;
  throw new Error(`"${name}" is neither a date nor the name of one`);
}

function periodOf(facts: Facts, p: RawPeriod): Period {
  if (p.kind === "after-event" && "fact" in p) {
    const v = facts[p.fact]?.value;
    if (v?.kind !== "period" || v.unit === "days" || v.unit === "years") throw new Error(`${p.fact} is not a period`);
    return { kind: p.kind, event: p.event, amount: v.amount, unit: v.unit };
  }
  if (p.kind === "after-date") return { ...p, from: dateOf(facts, p.from) };
  if (p.kind === "fixed-date") return { ...p, date: dateOf(facts, p.date) };
  return p as Period;
}

/** A later deadline takes its length from a fact. Plain "days" are counted as calendar days. */
function laterOf(facts: Facts, { fact, ...rest }: NonNullable<RawItem["later"]>[number]): LaterDeadline {
  const v = facts[fact]?.value;
  if (v?.kind !== "period" || v.unit === "hours" || v.unit === "years") throw new Error(`${fact} is not a period in days or months`);
  return { ...rest, amount: v.amount, unit: v.unit === "days" ? "calendar days" : v.unit, within: sayAmount(v.amount, v.unit) };
}

/** The items with their dates and versions worked out, but {names} still in the texts. */
export function resolveItems(raw: readonly RawItem[], facts: Facts = FACTS): CalendarItem[] {
  const items = raw.map(({ period, otherReading: o, later, ...i }): CalendarItem => {
    const startsOn = i.startsOn && dateOf(facts, i.startsOn);
    return {
      ...i,
      startsOn,
      period: periodOf(facts, period),
      ...(o ? { otherReading: { basis: o.basis, period: periodOf(facts, o.period), ...(o.from ? { from: dateOf(facts, o.from) } : {}) } } : {}),
      ...(later ? { later: later.map((l) => laterOf(facts, l)) } : {}),
      ...(i.mayChangeFrom ? { mayChangeFrom: dateOf(facts, i.mayChangeFrom) } : {}),
      startTitle: Object.values(facts).find((f) => f.title && f.value.kind === "date" && f.value.date === startsOn)?.title,
    };
  });
  for (const newer of items) {
    if (!newer.replaces) continue;
    const older = items.find((i) => i.id === newer.replaces);
    if (!older || !newer.startsOn) throw new Error(`${newer.id} replaces a rule we do not have, or has no start date`);
    /* a rule between two others ends when the later one starts */
    const later = items.find((i) => i.id === older.replacedBy);
    if (later && later.startsOn! > newer.startsOn) Object.assign(newer, { endsOn: older.endsOn, replacedBy: later.id });
    older.endsOn = addCalendarDays(newer.startsOn, -1);
    older.replacedBy = newer.id;
  }
  return items;
}

/** The items as the page shows them. */
export function prepareItems(raw: readonly RawItem[], facts: Facts = FACTS): CalendarItem[] {
  const items = resolveItems(raw, facts);
  const fill = filler(items, facts);
  return items.map((i) => fillAll(i, (text) => fill(text, i)));
}
