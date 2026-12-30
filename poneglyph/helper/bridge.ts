/* What the helper takes from the calendar. It is bundled again with every
   change of the approved rules, so it is also the test that an approval does
   not break a page: whatever the pages work out is worked out here first. */
import { buildBrief } from "@/lib/compliance-calendar/brief";
import { DOCUMENTS, dutiesOf, needsReading, type DocRecord } from "@/lib/compliance-calendar/documents";
import { formatDate, noDateText, placeOf } from "@/lib/compliance-calendar/engine";
import { FACTS } from "@/lib/compliance-calendar/facts";
import { EXCHANGE_DAYS } from "@/lib/compliance-calendar/holidays";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { EARLIEST_DATE, EVERYTHING, LATEST_DATE } from "@/lib/compliance-calendar/settings";
import { LAST_CHECKED } from "@/lib/compliance-calendar/sources";
import type { CalendarItem, Fact } from "@/lib/compliance-calendar/types";
import { buildView, inForceText, nextEntry, withinText } from "@/lib/compliance-calendar/view";
import { RULES_NOW } from "@/lib/rule-lab/approved";
import { replayApproved, replayTopics } from "@/lib/rule-lab/replay";
import { APPROVED } from "@/lib/rule-watch/approved";
import type { Limit } from "@/lib/rule-watch/draft";
import { AIF_KINDS, type Firm } from "@/lib/rule-watch/firms";
import type { CalendarFacts } from "./types";

/* the pages, on the day of the last check and on every day a new rule starts */
const days = [LAST_CHECKED, ...APPROVED.links.map((l) => l.startsOn)].filter((d) => d >= EARLIEST_DATE && d <= LATEST_DATE);
for (const day of new Set(days)) {
  buildView(ALL_ITEMS, EVERYTHING, day, EXCHANGE_DAYS);
  buildBrief(ALL_ITEMS, EVERYTHING, day, EXCHANGE_DAYS);
}
replayTopics();
replayApproved();

function whenOf(i: CalendarItem): string {
  const next = nextEntry(i, LAST_CHECKED, EXCHANGE_DAYS);
  const due = withinText(i) ?? (next ? `Next date ${formatDate(next.due)}` : placeOf(i) === "dated" ? "" : noDateText(i, LAST_CHECKED));
  return [due.replace(/\.$/, ""), inForceText(i)].filter(Boolean).join(". ");
}

function firmsOf({ appliesTo: { decidedBy }, alsoFor }: CalendarItem): Firm[] {
  if (decidedBy?.question === "runs-aif") return AIF_KINDS.filter((k) => decidedBy.appliesWhen.includes(k));
  return ["pms", ...(alsoFor ? AIF_KINDS : [])];
}

const FACT_OF = FACTS as Record<string, Fact>;
const numberOf = (id: string): string | null => {
  const v = FACT_OF[id]?.value;
  return v?.kind === "money" ? `Rs ${v.rupees}` : v?.kind === "percent" ? `${v.percent}%` : null;
};
const limits = new Map<string, Limit>();
for (const r of RULES_NOW) {
  for (const [, fact] of JSON.stringify(r.broken).matchAll(/"fact":"([^"]+)"/g)) {
    const now = numberOf(fact);
    if (now && !limits.has(fact)) limits.set(fact, { fact, now, about: r.name });
  }
}

const resultOf = (d: DocRecord): string => {
  const n = dutiesOf(d).length;
  return n ? `${n} ${n === 1 ? "duty" : "duties"} in the calendar` : (d.reason ?? d.note ?? d.verdict ?? d.status);
};

/** The group on Documents Covered with SEBI's rules for all firms. */
const SHARED_GROUP = 2;

export const facts: CalendarFacts = {
  lastChecked: LAST_CHECKED,
  held: DOCUMENTS.map((d) => {
    const quotes = (i: CalendarItem) => i.sources.filter((s) => s.doc === d.source && s.quote && !s.byEye).map((s) => s.quote!);
    return { id: d.id, source: d.source ?? null, title: d.title, number: d.number, date: d.date, link: d.link, mustRead: needsReading(d), result: resultOf(d), duties: dutiesOf(d).map((i) => ({ id: i.id, title: i.title, quotes: quotes(i), main: i.sources[0].doc === d.source })) };
  }),
  shared: [...new Set(DOCUMENTS.filter((d) => d.group === SHARED_GROUP && d.verdict === "Has PMS duties").flatMap((d) => d.title.match(/\([A-Z][^()]{5,}\)|\{.+\}/g) ?? []).filter((n) => !/amendment|last amended|with effect/i.test(n)))],
  duties: ALL_ITEMS.map((i) => ({ id: i.id, title: i.title, duty: i.duty, when: whenOf(i), firms: firmsOf(i) })),
  limits: [...limits.values()],
};
