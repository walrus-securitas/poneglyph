/* Rule Lab: rules approved on the New Rules page. When the new duty changes only
   a deadline or a number that a check reads from the data, the check goes on with
   the new one. Otherwise there is no automatic check yet, and from the start date
   the old check no longer answers: the officer decides. */
import { addCalendarDays } from "@/lib/compliance-calendar/dates";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { fillAll, filler } from "@/lib/compliance-calendar/prepare";
import type { CalendarItem, ISODate } from "@/lib/compliance-calendar/types";
import { APPROVED } from "@/lib/rule-watch/approved";
import type { ApprovedLink } from "@/lib/rule-watch/publish";
import { factDate } from "./check";
import { RAW_RULES } from "./rules";
import type { LabRule, LabSource } from "./types";

export const NO_CHECK = "No automatic check yet";

export interface ApprovedRule {
  title: string;
  /** the duty before the change, or null when it is new */
  before: string | null;
  startsOn: ISODate;
  /** checks that now use the new rule */
  updated: readonly LabRule[];
  /** checks that no longer answer, because the rule changed in another way */
  stopped: readonly LabRule[];
}

/** Every condition of a rule, as text, to see which duties and numbers it reads. */
const reads = (r: LabRule) => JSON.stringify([r.about, r.broken, r.exceptions?.map((e) => e.when), r.unclear?.map((u) => u.when)]);
const readsDuty = (r: LabRule, id: string) => [`"due":"${id}"`, `"next":"${id}"`].some((x) => reads(r).includes(x));
const readsFact = (r: LabRule, id: string) => reads(r).includes(`"fact":"${id}"`);

/** The same rule, reading another duty or number. */
function renamed(r: LabRule, names: readonly (readonly [string, string])[]): LabRule {
  const text = names.reduce((s, [from, to]) => s.replaceAll(`"${from}"`, `"${to}"`).replaceAll(`{${from}}`, `{${to}}`).replaceAll(`{${from}.`, `{${to}.`).replaceAll(`{${from}:`, `{${to}:`), JSON.stringify(r));
  return JSON.parse(text) as LabRule;
}

export function applyApproved(raw: readonly LabRule[], links: readonly ApprovedLink[], items: readonly CalendarItem[]): { rules: LabRule[]; approved: ApprovedRule[] } {
  let rules = [...raw];
  const approved: ApprovedRule[] = [];
  const find = (id: string | null) => items.find((i) => i.id === id) ?? null;

  for (const link of [...links].sort((a, b) => a.startsOn.localeCompare(b.startsOn))) {
    const { startsOn, limit } = link;
    const [now, old] = [find(link.item), find(link.replaces)];
    const over = (r: LabRule) => (r.until && factDate(r.until) <= startsOn) || (r.endsOn && r.endsOn < startsOn);
    const touched = rules.filter((r) => !over(r) && ((link.replaces && (r.duty === link.replaces || readsDuty(r, link.replaces))) || (limit && readsFact(r, limit.fact))));
    const updated: LabRule[] = [];
    const stopped: LabRule[] = [];
    if (now) {
      const source = now.sources[0] as LabSource;
      for (const r of touched) {
        const own = r.duty === link.replaces;
        const byDeadline = own && readsDuty(r, link.replaces!) && now.period.kind === old?.period.kind;
        const byNumber = own && !!limit && readsFact(r, limit.fact) && !readsDuty(r, link.replaces!);
        const base = { id: `${r.id}-${link.item}`, startsOn, sources: [source], endsOn: undefined };
        if (byDeadline || byNumber) updated.push({ ...renamed(r, [[link.replaces!, link.item!], ...(limit ? [[limit.fact, limit.newFact] as const] : [])]), ...base });
        else stopped.push({ ...r, ...base, says: `${now.duty}`, fix: "Ask the compliance officer.", duty: own ? now.id : r.duty, broken: { any: [] }, exceptions: undefined, unclear: undefined, extraTime: undefined, noCheck: `"${now.title}" changed this rule. ${NO_CHECK}, so the officer decides.` });
      }
    }
    rules = [...rules.map((r) => (touched.includes(r) ? { ...r, endsOn: addCalendarDays(startsOn, -1) } : r)), ...updated, ...stopped];
    approved.push({ title: now?.title ?? `Ended: ${old?.title ?? link.replaces}`, before: old?.title ?? null, startsOn, updated, stopped });
  }
  return { rules, approved };
}

const now = applyApproved(RAW_RULES, APPROVED.links, ALL_ITEMS);
const fill = filler(ALL_ITEMS);

/** The rules of rules.ts with every approved change, for Rule Replay and the Stop button. */
export const RULES_NOW: readonly LabRule[] = fillAll(now.rules, fill);
export const APPROVED_RULES: readonly ApprovedRule[] = fillAll(now.approved, fill);
