/* Compliance Calendar: our own choices about the page. None comes from SEBI. */
import type { FirmAnswer, FirmQuestionId } from "./firm-questions";
import type { ISODate } from "./types";

/** "Next 2 months". Overdue dates also stay in the first list this long. */
export const WINDOW_MONTHS = 2;
/** "Full list by month" */
export const LIST_MONTHS = 12;
/** How far ahead "Later" looks. */
export const FAR_MONTHS = 72;
/** Dates the page accepts. Keeps half-typed years out of the engine. */
export const EARLIEST_DATE: ISODate = "2026-01-01";
export const LATEST_DATE: ISODate = "2035-12-31";

/** What a question about a business counts as until it is answered. Every
    other question counts as "not sure", which keeps its duties on the page. */
export const UNANSWERED: Partial<Record<FirmQuestionId, FirmAnswer>> = { "runs-pms": "yes", "runs-aif": "no" };
/** The business that a duty is written for when it names no other one. */
export const MAIN_BUSINESS: FirmQuestionId = "runs-pms";
/** Answers that leave nothing out, for the officer's files. */
export const EVERYTHING = Object.fromEntries(Object.keys(UNANSWERED).map((q) => [q, "not-sure"])) as Partial<Record<FirmQuestionId, FirmAnswer>>;

/** How long a name, a period or a proof may be when a duty is marked done. */
export const DONE_LEAST_LETTERS = 2;
export const DONE_MOST_LETTERS = { covers: 80, by: 80, note: 1000 } as const;
