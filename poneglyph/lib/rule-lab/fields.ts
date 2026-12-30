/* Rule Lab: everything a rule may ask about a case. Words in {braces} come
   from facts.ts. `ask` says when a question matters; until that is known to be
   false, a blank answer counts as missing. */
import { fillAll, filler } from "@/lib/compliance-calendar/prepare";
import type { Cond } from "./types";

export type FieldKind = "choice" | "money" | "percent" | "date";

export interface Field {
  label: string;
  kind: FieldKind;
  help?: string;
  /** nothing below one rupee makes sense here */
  positive?: true;
  /** nothing above this makes sense here */
  max?: number;
  options?: readonly { value: string; label: string }[];
  ask?: Cond;
}

/** How an amount may be typed: plain digits, or digits with commas in the
    Indian or the western way. */
export const DIGITS = /^(\d+|\d{1,2}(,\d\d)*,\d{3}|\d{1,3}(,\d{3})+)(\.\d+)?$/;

const YES_NO = [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }];

const LOAD_YEARS = [
  { value: "first", label: "First year" }, { value: "second", label: "Second year" }, { value: "third", label: "Third year" },
  { value: "later", label: "Later" },
];

/** the limits on the firm's own group do not count mutual funds */
const OWN_GROUP = { all: [{ field: "related", is: "yes" }, { field: "security", is: ["shares", "debt"] }] } as const;

/** AIFs with the ordinary limits, so not Angel Funds */
const NOT_ANGEL = { field: "aif-kind", is: ["aif-1", "aif-2", "aif-3", "aif-special"] } as const;

const RAW = {
  /* ── the client and the service ── */
  service: {
    label: "Service", kind: "choice",
    options: [
      { value: "discretionary", label: "Discretionary (you decide)" },
      { value: "non-discretionary", label: "Non-discretionary (the client decides)" },
      { value: "advice", label: "Advice only" },
      { value: "co-investment", label: "Co-investment with an AIF you manage" },
      { value: "offshore", label: "Offshore fund, as eligible fund manager" },
      { value: "prim", label: "Mutual-fund-only service (PRIM)" },
    ],
  },
  accredited: { label: "Accredited investor, with a certificate valid today?", kind: "choice", options: YES_NO },
  "accredited-terms": {
    label: "Is the smaller amount in your Disclosure Document and agreed with the client?", kind: "choice", options: YES_NO,
    ask: { field: "accredited", is: "yes" },
  },
  "large-accredited": { label: "Large value accredited investor?", kind: "choice", options: YES_NO, help: "A separate class of accredited investor, with a much larger investment." },

  /* ── money coming in ── */
  payment: {
    label: "What kind of payment is it?", kind: "choice",
    options: [
      { value: "first", label: "First payment of a new client" },
      { value: "top-up", label: "Later payment by an existing client" },
      { value: "renewal", label: "Renewal when the agreement ends" },
      { value: "transfer", label: "Account moved from another portfolio manager" },
    ],
  },
  amount: { label: "Amount of this payment", kind: "money", positive: true, help: "The single payment, in money or securities. Do not add up several payments. For a renewal or a moved account, enter its value." },
  "invested-on": { label: "Invested on", kind: "date" },
  "first-invested": { label: "Amount first invested", kind: "money" },
  "value-now": { label: "Value today", kind: "money" },

  /* ── money going out ── */
  closing: { label: "Is the client closing the whole account?", kind: "choice", options: YES_NO },
  value: { label: "Value of the account before the payout", kind: "money", ask: { field: "closing", is: "no" } },
  "take-out": { label: "Amount to pay out", kind: "money", positive: true, ask: { field: "closing", is: "no" } },

  /* ── agreement and fees ── */
  "agreement-signed": { label: "Has the client signed the written agreement?", kind: "choice", options: YES_NO },
  "document-given": { label: "Did the client get the Disclosure Document before signing?", kind: "choice", options: YES_NO },
  "contents-complete": { label: "Does the agreement have everything on SEBI's list?", kind: "choice", options: [
    { value: "yes", label: "Yes" },
    { value: "schedule-missing", label: "No, but only points of the Schedule are missing" },
    { value: "no", label: "No, points of regulation 22(2) are missing" },
  ], help: "Until {regs-2026-start:day before}: Schedule IV and regulation 22(2). After that there is one list, the Third Schedule." },
  "fee-when": {
    label: "When is the fee charged?", kind: "choice",
    options: [
      { value: "before-service", label: "Before the service starts, such as a joining or set-up fee" },
      { value: "start-of-period", label: "At the start of a month, quarter or year, for that period" },
      { value: "after-service", label: "After the period it covers" },
    ],
  },

  "fee-value": { label: "Value of the account when the performance fee is charged", kind: "money" },
  "fee-gain": { label: "Gain on which the performance fee is charged", kind: "money", positive: true },
  "mark-term": { label: "Highest value on a fee date since the last renewal", kind: "money" },
  "mark-ever": { label: "Highest value on a fee date since the client joined", kind: "money" },
  "added-as-gain": { label: "Does the fee count money that the client added as a gain?", kind: "choice", options: YES_NO },
  "load-percent": { label: "Exit load, in percent of the payout", kind: "percent", max: 100 },
  "load-year": { label: "Year of the investment, counted from the last renewal", kind: "choice", options: LOAD_YEARS },
  "load-year-joined": { label: "Year of the investment, counted from the day the client joined", kind: "choice", options: LOAD_YEARS },
  "service-charges": { label: "All charges of the year for this service", kind: "money", positive: true },
  "paid-associate": { label: "Of these, paid to your firm or to one associate", kind: "money" },
  "associate-rate": {
    label: "The associate's rate", kind: "choice",
    options: [{ value: "same", label: "Not above what others charge" }, { value: "higher", label: "Above what others charge" }],
  },
  "two-fees": { label: "Does your group take a fee inside its mutual fund, and your firm a fee on the same money?", kind: "choice", options: YES_NO },

  /* ── client money and permissions ── */
  "kept-in": { label: "Where is the client's money?", kind: "choice", options: [{ value: "bank", label: "In a bank account" }, { value: "liquid-fund", label: "In a liquid mutual fund" }] },
  "kept-with": { label: "Whose money is in the same account?", kind: "choice", options: [{ value: "clients", label: "Only clients' money" }, { value: "firm", label: "Also the firm's own money" }] },
  "pays-for": { label: "What does the money pay for?", kind: "choice", options: [{ value: "own", label: "Only this client's own trades" }, { value: "another", label: "Another client's trade" }] },
  waited: { label: "How long has the money waited to be invested?", kind: "choice", options: [{ value: "days", label: "Some days" }, { value: "quarter", label: "A whole quarter" }] },
  "permission-for": {
    label: "What needs the client's permission?", kind: "choice",
    options: [{ value: "lending", label: "Lending the client's securities" }, { value: "off-market", label: "Moving securities off market" }, { value: "new-terms", label: "Changing the agreement" }],
  },
  "permission-how": {
    label: "How did the client permit it?", kind: "choice",
    options: [{ value: "none", label: "Not at all, or by silence" }, { value: "general", label: "By a general line in the agreement" }, { value: "each-time", label: "In writing, for this case" }],
  },

  /* ── investments in the firm's own group ── */
  related: { label: "Is the issuer a related party or associate of your firm?", kind: "choice", options: YES_NO },
  security: {
    label: "What are you buying?", kind: "choice",
    options: [
      { value: "shares", label: "Shares" },
      { value: "debt", label: "Debt or hybrid securities" },
      { value: "fund", label: "Mutual fund units, direct plan" },
    ],
  },
  rated: { label: "Does it have a credit rating?", kind: "choice", options: YES_NO, ask: { all: [{ field: "related", is: "yes" }, { field: "security", is: "debt" }] } },
  consent: {
    label: "The client's consent to invest in your group", kind: "choice",
    options: [
      { value: "given", label: "Given, on SEBI's form" },
      { value: "refused", label: "Refused" },
      { value: "not-asked", label: "Not asked yet" },
    ],
    ask: { field: "related", is: "yes" },
  },
  "special-client": { label: "Does the client manage money under a government mandate, or is it set up by its own Act?", kind: "choice", options: YES_NO, ask: { field: "related", is: "yes" } },
  assets: { label: "The client's total assets with you", kind: "money", positive: true, ask: OWN_GROUP },
  "held-company": { label: "Already held in this company, same type", kind: "money", help: "Same type means shares with shares, or debt and hybrid with debt and hybrid. Enter 0 for none.", ask: OWN_GROUP },
  "held-group": { label: "Already held in your whole group, same type", kind: "money", ask: OWN_GROUP },
  "held-all": { label: "Already held in your whole group, all types", kind: "money", help: "Shares, debt and hybrid together. Leave out mutual funds.", ask: OWN_GROUP },
  buying: { label: "Amount to buy", kind: "money", positive: true, ask: OWN_GROUP },
  waiver: { label: "Has the client waived the return to the limits?", kind: "choice", options: YES_NO, ask: OWN_GROUP },
  "own-limit": { label: "Did the client set a lower limit of their own?", kind: "choice", options: YES_NO, ask: OWN_GROUP },
  "own-limit-percent": { label: "The client's own limit, in percent of assets", kind: "percent", max: 100, ask: { all: [...OWN_GROUP.all, { field: "own-limit", is: "yes" }] } },
  "share-held": { label: "Share of the client's assets in one company of your group, when bought", kind: "percent", max: 100 },

  /* ── AIF: an investor ── */
  "aif-kind": {
    label: "What kind of AIF is it?", kind: "choice",
    options: [
      { value: "aif-1", label: "Category I, but none of the special kinds below" },
      { value: "aif-2", label: "Category II" },
      { value: "aif-3", label: "Category III" },
      { value: "aif-angel", label: "Angel Fund" },
      { value: "aif-special", label: "Special Situation Fund or Social Impact Fund" },
    ],
  },
  "aif-registered": {
    label: "When did SEBI register the Angel Fund?", kind: "choice", options: [{ value: "older", label: "On or before {aif-angel-old-funds}" }, { value: "newer", label: "After that day" }],
    ask: { field: "aif-kind", is: "aif-angel" },
  },
  "aif-investor": {
    label: "Who invests?", kind: "choice",
    options: [
      { value: "accredited", label: "An accredited investor, with a status valid today" },
      { value: "staff", label: "A director or employee of the AIF or its manager, not accredited" },
      { value: "other", label: "Someone else, not accredited" },
    ],
  },
  "aif-key-person": {
    label: "Is this person a key manager of the fund or its manager?", kind: "choice", options: YES_NO,
    ask: { all: [{ field: "aif-kind", is: "aif-angel" }, { field: "aif-investor", is: ["staff", "other"] }] },
  },
  "aif-commits": { label: "Amount the investor commits", kind: "money", positive: true, ask: NOT_ANGEL },

  /* ── AIF: an investment ── */
  "aif-large": { label: "Is it a large value fund for accredited investors?", kind: "choice", options: YES_NO, help: "Every investor is accredited and commits a very large amount.", ask: { field: "aif-kind", is: ["aif-1", "aif-2", "aif-3"] } },
  "aif-related": { label: "Is it an associate, or an AIF of the same manager or sponsor?", kind: "choice", options: YES_NO, help: "An associate is a company or partnership in which the AIF's or manager's people, the manager or the sponsor hold more than {aif-associate-share}." },
  "aif-approval": {
    label: "Did investors with at least {aif-associate-approval} by value approve it?", kind: "choice", options: YES_NO,
    ask: { all: [{ field: "aif-kind", is: ["aif-1", "aif-2", "aif-3"] }, { field: "aif-related", is: "yes" }] },
  },
  "aif-investable": { label: "Investable funds of the scheme", kind: "money", positive: true, help: "The corpus less the estimated costs of running the fund. For listed shares a Category III fund may use the net asset value, if its memorandum says so.", ask: NOT_ANGEL },
  "aif-held": { label: "Already invested in this company", kind: "money", help: "Count what the scheme holds through other AIFs too. Enter 0 for none." },
  "aif-buying": { label: "Amount to invest now", kind: "money", positive: true },

  /* ── AIF: leverage ── */
  "aif-net-assets": { label: "Net asset value of the scheme", kind: "money", positive: true, help: "Leave out units of other AIFs." },
  "aif-exposure": { label: "Exposure after the trade", kind: "money", help: "Long and short positions added up, after the offsets that SEBI permits." },

  /* ── the firm's own filings ── */
  "changed-on": { label: "The change took effect on", kind: "date" },
  "told-sebi-on": { label: "Told SEBI on", kind: "date" },
  "told-clients-on": { label: "Told clients on", kind: "date" },
  "year-end": { label: "Financial year that ended on", kind: "date" },
  "yearly-filed-on": { label: "Yearly update filed on", kind: "date" },
  "checked-on": { label: "Checked on", kind: "date" },
  "liquid-free": { label: "Liquid assets that are not pledged", kind: "money" },
  "holiday-list": { label: "A holiday list that covers these dates", kind: "date" },
  "whose-holidays": { label: "Whose holidays count", kind: "date" },
} as const satisfies Record<string, Omit<Field, "ask"> & { ask?: unknown }>;

export type FieldId = keyof typeof RAW;

export const RAW_FIELDS: Readonly<Record<FieldId, Field>> = RAW;
export const FIELDS: Readonly<Record<FieldId, Field>> = fillAll(RAW_FIELDS, filler([]));
