/* Rule Lab: the most important AIF checks, as data. They work like the PMS ones
   and are shown only when the firm says that it runs an AIF. The questions of
   each check are in fields.ts. */
import { addCalendarDays } from "@/lib/compliance-calendar/dates";
import { FACTS, type FactId } from "@/lib/compliance-calendar/facts";
import type { Action, Example } from "./actions";
import { factDate } from "./check";
import type { SampleCase, Topic } from "./sample-cases";
import type { CaseFacts, Cond, LabRule, LabSource } from "./types";

const is = (field: Extract<Cond, { field: unknown }>["field"], ...values: string[]): Cond => ({ field, is: values });
const of = (fact: FactId): LabSource => FACTS[fact].source;
const regs = (paragraph: string, quote: string): LabSource => ({ doc: "AIF-REGS", paragraph, quote });
const mc = (paragraph: string, quote: string): LabSource => ({ doc: "AIF-MC-2026", paragraph, quote });
const NEVER: Cond = { any: [] };

const ORDINARY = is("aif-kind", "aif-1", "aif-2", "aif-3");
const SPECIAL = is("aif-kind", "aif-special");
const ANGEL = is("aif-kind", "aif-angel");
const CAT_1_2 = is("aif-kind", "aif-1", "aif-2");
const CAT_3 = is("aif-kind", "aif-3");

/** Angel Funds may take money from others up to and including this day. */
const LAST_DAY_FOR_OTHERS = factDate("aif-angel-accredited-date");
const ONLY_ACCREDITED = addCalendarDays(LAST_DAY_FOR_OTHERS, 1);

const under = (who: string, limit: FactId): Cond => ({ all: [is("aif-investor", who), { less: ["aif-commits", { fact: limit }] }] });
const IN_COMPANY = { sum: ["aif-held", "aif-buying"] } as const;
const NOT_SPECIAL_KNOWN = "Special Situation Funds and Social Impact Funds have rules of their own, and this check does not know them. The officer decides.";

const companyLimit = (id: string, about: Cond, limit: FactId, name: string, says: string, source: LabSource, duty: string): LabRule => ({
  id, subject: "aif-holding", name, says, duty, about, strength: "rule",
  fix: "Invest less, so that the scheme stays within the limit.",
  sources: [source],
  broken: { more: [IN_COMPANY, { percent: { fact: limit }, of: "aif-investable" }] },
});

export const AIF_LAB_RULES: readonly LabRule[] = [
  /* ── an investor ── */
  {
    id: "aif-least",
    subject: "aif-investor",
    name: "Smallest investment in an AIF",
    says: "Take at least {aif-least} from an investor, or {aif-least-staff} from a director or employee of the AIF or its manager.",
    fix: "Take nothing until the investor commits the full amount.",
    duty: "aif-investor-minimum",
    strength: "rule",
    sources: [of("aif-least"), of("aif-least-staff")],
    about: ORDINARY,
    exceptions: [{ when: is("aif-investor", "accredited"), why: "The lower limit does not apply to an accredited investor.", source: regs("10(c), second proviso", "this clause shall not apply to an accredited investor") }],
    broken: { any: [under("other", "aif-least"), under("staff", "aif-least-staff")] },
  },
  {
    id: "aif-least-special",
    subject: "aif-investor",
    name: "Smallest investment in a special kind of fund",
    says: "Special Situation Funds need larger amounts. Some Social Impact Funds need much smaller ones.",
    fix: "Look up the amount for this kind of fund.",
    duty: "aif-special-situations",
    strength: "rule",
    sources: [of("aif-special-least"), regs("10(c), last proviso", "in case of a social impact fund which invests only in securities of not for profit organizations")],
    about: SPECIAL,
    noCheck: NOT_SPECIAL_KNOWN,
    broken: NEVER,
  },
  {
    id: "aif-angel-new-funds",
    subject: "aif-investor",
    name: "Who may invest in an Angel Fund until {aif-angel-accredited-date}",
    says: "An Angel Fund registered after {aif-angel-old-funds} takes only accredited investors, and its own key managers. An older one may still offer investments to up to {aif-angel-others} who are not accredited.",
    fix: "Take no money until the investor is accredited.",
    duty: "aif-angel-accredited-only",
    strength: "rule",
    endsOn: LAST_DAY_FOR_OTHERS,
    sources: [mc("8.1.1", "shall on-board and offer investment opportunities to Accredited Investors only"), regs("19D(1)", "Angel funds shall raise funds only from accredited investors by way of issue of units")],
    about: ANGEL,
    exceptions: [{ when: is("aif-key-person", "yes"), why: "The fund's and the manager's own key managers may invest.", source: regs("19D(1), proviso", "the key management personnel of an angel fund or its manager may invest in the angel fund") }],
    broken: { all: [is("aif-registered", "newer"), is("aif-investor", "staff", "other")] },
  },
  {
    id: "aif-angel-all-funds",
    subject: "aif-investor",
    name: "Who may invest in an Angel Fund after {aif-angel-accredited-date}",
    says: "After {aif-angel-accredited-date} every Angel Fund takes money for investments only from accredited investors, and from its own key managers.",
    fix: "Take no money until the investor is accredited.",
    duty: "aif-angel-accredited-only",
    strength: "rule",
    startsOn: ONLY_ACCREDITED,
    sources: [mc("8.1.2(b)", "shall not accept contribution for investment in an investee company from non-Accredited Investors, post March 31, 2027"), regs("19D(1)", "Angel funds shall raise funds only from accredited investors by way of issue of units")],
    about: ANGEL,
    exceptions: [{ when: is("aif-key-person", "yes"), why: "The fund's and the manager's own key managers may invest.", source: regs("19D(1), proviso", "the key management personnel of an angel fund or its manager may invest in the angel fund") }],
    broken: is("aif-investor", "staff", "other"),
  },

  /* ── an investment ── */
  companyLimit("aif-company", { all: [CAT_1_2, is("aif-large", "no")] }, "aif-company-limit", "Limit for one company (Category I and II)", "Put at most {aif-company-limit} of the investable funds into one company, directly or through other AIFs.", of("aif-company-limit"), "aif-company-limit"),
  companyLimit("aif-company-large", { all: [CAT_1_2, is("aif-large", "yes")] }, "aif-company-limit-large", "Limit for one company (large value fund, Category I and II)", "A large value fund may put up to {aif-company-limit-large} of the investable funds into one company.", of("aif-company-limit-large"), "aif-company-limit"),
  companyLimit("aif-3-company", { all: [CAT_3, is("aif-large", "no")] }, "aif-3-company-limit", "Limit for one company (Category III)", "Put at most {aif-3-company-limit} of the investable funds into one company, directly or through other AIFs.", of("aif-3-company-limit"), "aif-3-company-limit"),
  companyLimit("aif-3-company-large", { all: [CAT_3, is("aif-large", "yes")] }, "aif-3-company-limit-large", "Limit for one company (large value fund, Category III)", "A large value fund may put up to {aif-3-company-limit-large} of the investable funds into one company.", of("aif-3-company-limit-large"), "aif-3-company-limit"),
  {
    id: "aif-company-special",
    subject: "aif-holding",
    name: "Limits for a special kind of fund",
    says: "Special Situation Funds and Social Impact Funds have investment rules of their own.",
    fix: "Look up the rules for this kind of fund.",
    duty: "aif-special-situations",
    strength: "rule",
    sources: [regs("19J", "clauses (a), (c) and (e) of sub-regulation (1) of regulation 15"), regs("19M(1)", "Special situation funds shall invest only in special situation assets")],
    about: SPECIAL,
    noCheck: NOT_SPECIAL_KNOWN,
    broken: NEVER,
  },
  {
    id: "aif-angel-amount",
    subject: "aif-holding",
    name: "Size of an Angel Fund's investment",
    says: "An Angel Fund invests {aif-angel-least} to {aif-angel-most} in one company.",
    fix: "Change the amount so that it is within the two limits.",
    duty: "aif-angel-investments",
    strength: "rule",
    sources: [of("aif-angel-least")],
    about: ANGEL,
    broken: { any: [{ less: [IN_COMPANY, { fact: "aif-angel-least" }] }, { more: [IN_COMPANY, { fact: "aif-angel-most" }] }] },
  },
  {
    id: "aif-associate",
    subject: "aif-own-group",
    name: "Investors' approval for an associate",
    says: "Invest in an associate, or in an AIF of the same manager or sponsor, only when investors with at least {aif-associate-approval} by value have approved.",
    fix: "Ask the investors first, and wait for their approval.",
    duty: "aif-associate-deals",
    strength: "rule",
    sources: [of("aif-associate-approval"), mc("17.6.2", "prior to every investment in an associate or in units of an AIF managed or sponsored by Manager, Sponsor or associates of Manager or Sponsor")],
    about: ORDINARY,
    broken: { all: [is("aif-related", "yes"), is("aif-approval", "no")] },
  },
  {
    id: "aif-angel-associate",
    subject: "aif-own-group",
    name: "No associates for an Angel Fund",
    says: "An Angel Fund never invests in an associate.",
    fix: "Do not make this investment.",
    duty: "aif-angel-investments",
    strength: "rule",
    sources: [regs("19F(4)", "Angel funds shall not invest in associates")],
    about: ANGEL,
    broken: is("aif-related", "yes"),
  },

  /* ── leverage ── */
  {
    id: "aif-leverage",
    subject: "aif-exposure-limit",
    name: "Limit on leverage (Category III)",
    says: "Keep the exposure of the scheme at or under {aif-leverage} its net asset value, at all times.",
    fix: "Do not make this trade, or first close other positions.",
    duty: "aif-3-leverage",
    strength: "rule",
    sources: [of("aif-leverage"), mc("7.3.1", "It shall be responsibility of the AIFs to ensure that the leverage shall not exceed the specified limit at all times"), mc("7.2.4", "after excluding the value of investment in units of other AIFs")],
    broken: { more: ["aif-exposure", { times: { fact: "aif-leverage" }, of: "aif-net-assets" }] },
  },
];

/* ── Stop button ─────────────────────────────────────────────────────── */

export const AIF_ACTIONS: readonly Action[] = [
  {
    id: "aif-accept",
    title: "AIF: Take an investor's money",
    fields: ["aif-kind", "aif-registered", "aif-investor", "aif-key-person", "aif-commits"],
    subjects: ["aif-investor"],
    notChecked: "KYC and money-laundering checks, the number of investors, two people who invest together, the first payment in an open-ended scheme, and investors from abroad.",
    mustFit: [],
  },
  {
    id: "aif-invest",
    title: "AIF: Invest in a company",
    fields: ["aif-kind", "aif-large", "aif-related", "aif-approval", "aif-investable", "aif-held", "aif-buying"],
    subjects: ["aif-holding", "aif-own-group"],
    notChecked: "What each category must mainly invest in, credit default swaps, investments abroad, checks on investors before an investment, and for Angel Funds: whether the company is a start-up and how many investors take part.",
    mustFit: [{ check: { not: { more: ["aif-held", "aif-investable"] } }, otherwise: "The scheme cannot hold more in one company than it has to invest." }],
  },
  {
    id: "aif-trade",
    title: "AIF: Trade with leverage (Category III)",
    fields: ["aif-net-assets", "aif-exposure"],
    subjects: ["aif-exposure-limit"],
    notChecked: "Whether investors agreed to leverage, the daily report to the custodian, how the exposure was worked out, and borrowing by other kinds of AIF.",
    mustFit: [],
  },
];

const CRORE = 10_000_000;
const COMPANY: CaseFacts = { "aif-kind": "aif-2", "aif-large": "no", "aif-related": "no", "aif-investable": 100 * CRORE, "aif-held": 20 * CRORE };

export const AIF_EXAMPLES: readonly Example[] = [
  { id: "aif-small", title: "AIF: A new investor commits too little", action: "aif-accept", answers: { "aif-kind": "aif-2", "aif-investor": "other", "aif-commits": 0.6 * CRORE } },
  { id: "aif-small-accredited", title: "AIF: An accredited investor commits the same", action: "aif-accept", answers: { "aif-kind": "aif-2", "aif-investor": "accredited", "aif-commits": 0.6 * CRORE } },
  { id: "aif-one-company", title: "AIF: Too much money in one company", action: "aif-invest", answers: { ...COMPANY, "aif-buying": 10 * CRORE } },
  { id: "aif-no-vote", title: "AIF: An associate, without the investors' approval", action: "aif-invest", answers: { ...COMPANY, "aif-related": "yes", "aif-approval": "no", "aif-buying": 2 * CRORE } },
  { id: "aif-too-much-leverage", title: "AIF: A trade that goes over the leverage limit", action: "aif-trade", answers: { "aif-net-assets": 100 * CRORE, "aif-exposure": 215 * CRORE } },
];

/* ── Rule Replay ─────────────────────────────────────────────────────── */

export const AIF_TOPICS: readonly Topic[] = [
  { id: "aif-angel", title: "AIF: Who may invest through an Angel Fund", duties: ["aif-angel-accredited-only"], change: { date: ONLY_ACCREDITED, text: "Angel Funds take only accredited investors" } },
];

const angel = (n: number, title: string, on: string, facts: CaseFacts): SampleCase => ({
  id: `aif-angel-${n}`, topic: "aif-angel", title, subjects: ["aif-investor"], facts: { "aif-kind": "aif-angel", ...facts }, events: [{ date: on, text: "The investor paid" }],
});
export const AIF_CASES: readonly SampleCase[] = [
  angel(1, "Older fund, investor without accreditation", "2026-02-10", { "aif-registered": "older", "aif-investor": "other", "aif-key-person": "no" }),
  angel(2, "Older fund, accredited investor", "2026-03-18", { "aif-registered": "older", "aif-investor": "accredited" }),
  angel(3, "Older fund, an employee of the manager who is not a key manager", "2026-06-03", { "aif-registered": "older", "aif-investor": "staff", "aif-key-person": "no" }),
  angel(4, "Newer fund, investor without accreditation", "2026-07-22", { "aif-registered": "newer", "aif-investor": "other", "aif-key-person": "no" }),
  angel(5, "Newer fund, its own key manager", "2026-08-05", { "aif-registered": "newer", "aif-investor": "staff", "aif-key-person": "yes" }),
  angel(6, "Older fund, nobody noted the investor's status", "2026-10-14", { "aif-registered": "older" }),
];
