/* The one holiday list, used by every tool. Data only: the trading holidays of
   the stock exchanges, from their own notices. Holidays on a Saturday or Sunday
   are left out, because they change nothing. The notices themselves are in
   documents.ts. No source says whose holidays count for most PMS deadlines, so
   that stays a question for the officer. */
import type { ISODate, WorkingCalendar } from "./types";

/** "Whose holidays count for 'working days'?" in open-questions.ts */
export const HOLIDAY_QUESTION = 1;

export interface HolidayList {
  year: number;
  /** ids in documents.ts: the notice, then any change to it */
  docs: readonly string[];
  days: readonly { date: ISODate; name: string }[];
}

export const HOLIDAY_LISTS: readonly HolidayList[] = [
  {
    year: 2025,
    docs: ["nse-65587"],
    days: [
      { date: "2025-02-26", name: "Mahashivratri" },
      { date: "2025-03-14", name: "Holi" },
      { date: "2025-03-31", name: "Id-Ul-Fitr" },
      { date: "2025-04-10", name: "Shri Mahavir Jayanti" },
      { date: "2025-04-14", name: "Dr. Baba Saheb Ambedkar Jayanti" },
      { date: "2025-04-18", name: "Good Friday" },
      { date: "2025-05-01", name: "Maharashtra Day" },
      { date: "2025-08-15", name: "Independence Day" },
      { date: "2025-08-27", name: "Ganesh Chaturthi" },
      { date: "2025-10-02", name: "Mahatma Gandhi Jayanti and Dussehra" },
      { date: "2025-10-21", name: "Diwali Laxmi Pujan" },
      { date: "2025-10-22", name: "Diwali-Balipratipada" },
      { date: "2025-11-05", name: "Prakash Gurpurb Sri Guru Nanak Dev" },
      { date: "2025-12-25", name: "Christmas" },
    ],
  },
  {
    year: 2026,
    docs: ["nse-71775", "nse-72260"],
    days: [
      { date: "2026-01-15", name: "Municipal Corporation Election in Maharashtra" },
      { date: "2026-01-26", name: "Republic Day" },
      { date: "2026-03-03", name: "Holi" },
      { date: "2026-03-26", name: "Shri Ram Navami" },
      { date: "2026-03-31", name: "Shri Mahavir Jayanti" },
      { date: "2026-04-03", name: "Good Friday" },
      { date: "2026-04-14", name: "Dr. Baba Saheb Ambedkar Jayanti" },
      { date: "2026-05-01", name: "Maharashtra Day" },
      { date: "2026-05-28", name: "Bakri Id" },
      { date: "2026-06-26", name: "Muharram" },
      { date: "2026-09-14", name: "Ganesh Chaturthi" },
      { date: "2026-10-02", name: "Mahatma Gandhi Jayanti" },
      { date: "2026-10-20", name: "Dussehra" },
      { date: "2026-11-10", name: "Diwali-Balipratipada" },
      { date: "2026-11-24", name: "Prakash Gurpurb Sri Guru Nanak Dev" },
      { date: "2026-12-25", name: "Christmas" },
    ],
  },
  {
    year: 2027,
    docs: ["bse-20261222-8"],
    days: [
      { date: "2027-01-26", name: "Republic Day" },
      { date: "2027-03-10", name: "Ramzan Id" },
      { date: "2027-03-22", name: "Holi" },
      { date: "2027-03-26", name: "Good Friday" },
      { date: "2027-04-14", name: "Dr. Babasaheb Ambedkar Jayanti" },
      { date: "2027-04-15", name: "Shri Ram Navami" },
      { date: "2027-04-19", name: "Shri Mahavir Jayanti" },
      { date: "2027-05-17", name: "Bakri Id" },
      { date: "2027-06-16", name: "Muharram" },
      { date: "2027-10-29", name: "Diwali Laxmi Pujan" },
    ],
  },
];

const years = HOLIDAY_LISTS.map((l) => l.year);

export const EXCHANGE_DAYS: WorkingCalendar = {
  label: `Stock exchange holidays, ${Math.min(...years)} to ${Math.max(...years)}`,
  from: `${Math.min(...years)}-01-01`,
  to: `${Math.max(...years)}-12-31`,
  holidays: HOLIDAY_LISTS.flatMap((l) => l.days),
};
