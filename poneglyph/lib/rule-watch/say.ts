/* New rules: the texts of the page. Pure functions, and no import from the
   calendar's data, so that an approval does not reload the page. */
import { addCalendarDays } from "@/lib/compliance-calendar/dates";
import { sayDate } from "./publish";
import type { Deadline, DutyDraft, Proposal, WatchItem } from "./types";

const EVERY = { month: "month", quarter: "quarter", "financial year": "financial year" } as const;
const amountOf = (d: Deadline) => (d.amount === 1 ? `1 ${d.unit!.replace(/s$/, "")}` : `${d.amount} ${d.unit}`);

export function deadlineText(d: Deadline): string {
  switch (d.kind) {
    case "after-event": return `${d.waitWorkingDays ? `After ${d.waitWorkingDays} working days have gone by, within` : "Within"} ${amountOf(d)}. The clock starts when: ${d.event}.`;
    case "after-date": return `Within ${amountOf(d)} from ${sayDate(d.countFrom!)}.`;
    case "fixed-date": return `By ${sayDate(d.date!)}.`;
    case "after-period-end": return `Within ${amountOf(d)} after the end of each ${EVERY[d.every!]}.`;
    case "day-of-next-month": return `By day ${d.day} of the next month.`;
    case "repeats": return `Every ${EVERY[d.every!]}. ${d.note}`;
    case "ongoing": return `No filing date. ${d.note}`;
    case "not-known": return `Date not confirmed. ${d.note}`;
  }
}

/** When it starts, or which date we use when the document names none. */
export const startText = (n: DutyDraft, i: Pick<WatchItem, "date" | "foundAt">): string =>
  n.startsOn ? sayDate(n.startsOn) : `Not stated. We use ${sayDate(i.date ?? i.foundAt.slice(0, 10))}, the date of the document.`;

export const lastDayText = (p: Proposal, i: Pick<WatchItem, "date" | "foundAt">): string =>
  sayDate(addCalendarDays(p.next.startsOn ?? i.date ?? i.foundAt.slice(0, 10), -1));

const TIME = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" });
/** "24 Dec 2026, 18:05", always the time in India. */
export const sayTime = (iso: string): string => `${TIME.format(new Date(iso))} IST`;

export type Place = "Waiting for you" | "In progress" | "Decided" | "Not relevant";

/** The list on the page that a document belongs to. */
export function placeOf(i: WatchItem): Place {
  if (i.stage === "To read" || i.stage === "To draft") return "In progress";
  if (i.stage === "Closed") return i.history.length || i.sorted?.as !== "Not relevant" ? "Decided" : "Not relevant";
  if (i.stage === "For the officer" || !i.proposals.length) return "Waiting for you";
  return i.proposals.some((p) => p.state === "Waiting") ? "Waiting for you" : "Decided";
}
