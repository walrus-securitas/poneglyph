/* Rule Replay: one made-up firm and its made-up past cases. No real client,
   holding or filing. The cases were chosen to reach each rule's edges, not to
   show how often something happens. */
import type { ISODate } from "@/lib/compliance-calendar/types";
import type { CaseFacts, Subject } from "./types";

export const SAMPLE_FIRM = {
  name: "Sample PMS firm (made up)",
  about: "It manages money with and without discretion, runs co-investments beside its own AIF, and looks after one offshore fund.",
};

export interface Topic {
  id: "change" | "liquid" | "minimum" | "yearly" | "holding" | "same" | "aif-angel";
  title: string;
  /** calendar duties: who is affected, and the steps to fix it */
  duties: readonly string[];
  /** the day the rules change, when it is not the start of the 2026 Regulations */
  change?: ChangeDay;
}

export interface ChangeDay { date: ISODate; text: string }

export const TOPICS: readonly Topic[] = [
  { id: "change", title: "Telling SEBI and clients about a material change", duties: ["disclosure-document-change"] },
  { id: "liquid", title: "Liquid assets", duties: ["liquid-assets"] },
  { id: "minimum", title: "Smallest investment", duties: ["minimum-investment-old-clients"] },
  { id: "yearly", title: "Yearly update of the Disclosure Document", duties: ["disclosure-document-yearly"] },
  { id: "holding", title: "Old investments in the firm's own group", duties: ["old-investment-limits"] },
  { id: "same", title: "Fees, agreements and consent", duties: ["fee-limits", "before-client-signs", "related-party-limits"] },
];

export interface SampleCase {
  id: string;
  topic: Topic["id"];
  title: string;
  /** the rules it is tried on */
  subjects: readonly Subject[];
  facts: CaseFacts;
  /** other days in the story, for the timeline */
  events?: readonly { date: string; text: string }[];
}

const LAKH = 100_000;
const newClient = { service: "discretionary", payment: "first", accredited: "no" } as const;
const change = (n: number, title: string, on: string, sebi: string, clients: string): SampleCase => ({
  id: `change-${n}`, topic: "change", title, subjects: ["change-filing"],
  facts: { "changed-on": on, ...(sebi ? { "told-sebi-on": sebi } : {}), "told-clients-on": clients },
});
const liquid = (n: number, title: string, on: string, lakh: number | null): SampleCase => ({
  id: `liquid-${n}`, topic: "liquid", title, subjects: ["liquid"],
  facts: { "checked-on": on, ...(lakh === null ? {} : { "liquid-free": lakh * LAKH }) },
});
const payment = (n: number, title: string, on: string, lakh: number, facts: CaseFacts = {}): SampleCase => ({
  id: `minimum-${n}`, topic: "minimum", title, subjects: ["minimum"],
  facts: { ...newClient, ...facts, amount: lakh * LAKH }, events: [{ date: on, text: "The money arrived" }],
});
const oldClient = (n: number, title: string, on: string, first: number, now: number): SampleCase => ({
  id: `minimum-${n}`, topic: "minimum", title, subjects: ["old-minimum"],
  facts: { service: "discretionary", accredited: "no", "invested-on": on, "first-invested": first * LAKH, "value-now": now * LAKH },
});
const yearly = (n: number, title: string, end: string, filed: string): SampleCase => ({
  id: `yearly-${n}`, topic: "yearly", title, subjects: ["yearly-document"], facts: { "year-end": end, "yearly-filed-on": filed },
});
const holding = (n: number, title: string, on: string, share: number): SampleCase => ({
  id: `holding-${n}`, topic: "holding", title, subjects: ["held-limits"], facts: { "invested-on": on, "share-held": share },
});
const signed = { "agreement-signed": "yes", "document-given": "yes" } as const;

export const SAMPLE_CASES: readonly SampleCase[] = [
  change(1, "New fee schedule, filed after six working days", "2026-02-02", "2026-02-10", "2026-02-10"),
  change(2, "New investment approach, filed with SEBI after two weeks", "2026-03-16", "2026-03-30", "2026-03-20"),
  change(3, "New principal officer, clients told last", "2025-11-03", "2025-11-12", "2025-11-20"),
  change(4, "New owner in control, with a holiday in between", "2026-01-19", "2026-01-29", "2026-01-29"),
  change(5, "Higher custody charges, everyone told after two weeks", "2026-06-12", "2026-06-26", "2026-06-26"),
  change(6, "Investment approach dropped, no filing date on record", "2025-08-08", "", "2025-08-14"),
  change(7, "New fee schedule, forgotten for four weeks", "2026-09-21", "2026-10-19", "2026-10-19"),

  liquid(1, "March check, with money in liquid funds", "2026-03-31", 80),
  liquid(2, "June check, after a bank deposit was pledged", "2026-06-30", 35),
  liquid(3, "September check, exactly at the limit", "2026-09-30", 50),
  liquid(4, "November check, nobody noted what is pledged", "2026-11-30", null),

  payment(1, "New client, one payment", "2026-04-06", 60),
  payment(2, "New client, first part of a larger sum", "2025-12-08", 40),
  payment(3, "Accredited investor with a small first payment", "2026-05-11", 20, { accredited: "yes", "accredited-terms": "yes" }),
  payment(4, "Existing client adds a small amount", "2026-07-13", 10, { payment: "top-up" }),
  oldClient(5, "Client since 2018, small then and small now", "2018-07-02", 25, 32),
  oldClient(6, "Client since 2017, small then and large now", "2017-11-13", 30, 71),
  oldClient(7, "Client since 2019, large from the start", "2019-04-08", 75, 90),
  payment(8, "Agreement renewed after a weak market", "2026-08-03", 44, { payment: "renewal" }),
  payment(9, "Co-investment beside the firm's AIF", "2026-02-16", 15, { service: "co-investment" }),

  yearly(1, "Update filed well in time", "2024-03-31", "2024-08-21"),
  yearly(2, "Update filed only when fees changed", "2025-03-31", "2025-11-14"),
  yearly(3, "Update filed on the last day", "2026-03-31", "2026-09-30"),

  holding(1, "Shares of the parent company, bought in 2019", "2019-05-20", 22),
  holding(2, "Shares of a sister company, bought in 2021", "2021-06-14", 18),
  holding(3, "Bonds of a sister company, bought in 2023", "2023-07-10", 12),
  holding(4, "Shares of the parent company, bought in 2024", "2024-02-12", 19),

  { id: "same-1", topic: "same", title: "Joining fee for a discretionary client", subjects: ["fee"], facts: { service: "discretionary", "fee-when": "before-service" }, events: [{ date: "2026-01-12", text: "The fee was charged" }] },
  { id: "same-2", topic: "same", title: "Set-up fee for a co-investment", subjects: ["fee"], facts: { service: "co-investment", "fee-when": "before-service" }, events: [{ date: "2026-02-16", text: "The fee was charged" }] },
  { id: "same-3", topic: "same", title: "Shares bought three days before the client signed", subjects: ["agreement"], facts: { service: "discretionary", "agreement-signed": "no", "document-given": "yes" }, events: [{ date: "2026-05-04", text: "The first shares were bought" }, { date: "2026-05-07", text: "The client signed the agreement" }] },
  {
    id: "same-4", topic: "same", title: "Shares of the parent company bought without asking the client", subjects: ["consent", "limits"],
    facts: {
      service: "discretionary", related: "yes", security: "shares", consent: "not-asked", "special-client": "no", assets: 200 * LAKH,
      "held-company": 0, "held-group": 0, "held-all": 0, buying: 10 * LAKH, "own-limit": "no",
    },
    events: [{ date: "2026-03-09", text: "The shares were bought" }],
  },
  { id: "same-5", topic: "same", title: "New client, papers first, then the agreement", subjects: ["agreement"], facts: { service: "non-discretionary", ...signed }, events: [{ date: "2026-06-08", text: "The client signed the agreement" }, { date: "2026-06-10", text: "The first shares were bought" }] },
  { id: "looser-1", topic: "same", title: "Set-up fee for the offshore fund", subjects: ["fee"], facts: { service: "offshore", "fee-when": "before-service" }, events: [{ date: "2026-04-20", text: "The fee was charged" }] },
];
