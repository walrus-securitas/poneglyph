/* Rule Lab: the rules, as data. Numbers and dates come from facts.ts and from
   the calendar's duties, by name. Each source has its exact words. Where the
   words can be read in two ways, the rule names a question for the officer. */
import { FACTS, type FactId } from "@/lib/compliance-calendar/facts";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { fillAll, filler } from "@/lib/compliance-calendar/prepare";
import { AIF_LAB_RULES } from "./aif";
import type { Cond, Exception, LabRule, LabSource } from "./types";

const OLD = { until: "regs-2026-start" } as const;
const NEW = { from: "regs-2026-start" } as const;

/** the source that stands beside a number in facts.ts */
const of = (fact: FactId): LabSource => FACTS[fact].source;

const is = (field: Extract<Cond, { field: unknown }>["field"], ...values: string[]): Cond => ({ field, is: values });
const NEVER: Cond = { any: [] };

/* ── who is exempt ───────────────────────────────────────────────────── */

const ACCREDITED: Cond = { all: [is("accredited", "yes"), is("accredited-terms", "yes")] };
const accreditedWhy = "The minimum does not apply to an accredited investor, when the Disclosure Document says so and the client has agreed the terms.";
const coInvestmentWhy = "The minimum does not apply to co-investment.";
const offshoreWhy = "This rule does not apply to work for offshore funds as an eligible fund manager.";

const NO_MINIMUM: readonly Exception[] = [
  { when: ACCREDITED, why: accreditedWhy, source: { doc: "REG-2020", paragraph: "23(2), second proviso", quote: "the requirement of minimum investment amount per client shall not apply to an accredited investor", ...OLD } },
  { when: ACCREDITED, why: accreditedWhy, source: { doc: "REG-2026", paragraph: "16(4)", quote: "shall not apply to an accredited investor, subject to appropriate disclosures in the Disclosure Documents", ...NEW } },
  { when: is("service", "co-investment"), why: coInvestmentWhy, source: { doc: "REG-2020", paragraph: "23(2), third proviso", quote: "the requirement of minimum investment amount per client shall not apply to the Co-investment Portfolio Manager", ...OLD } },
  { when: is("service", "co-investment"), why: coInvestmentWhy, source: { doc: "REG-2026", paragraph: "13(e)", quote: "(e) Regulation 16(3) and (6)", ...NEW } },
  { when: is("service", "offshore"), why: offshoreWhy, source: { doc: "REG-2020", paragraph: "20(ii)", quote: "sub-regulation (2), (3), (4), (8) and (9) of Regulation 23", ...OLD } },
  { when: is("service", "offshore"), why: offshoreWhy, source: { doc: "REG-2026", paragraph: "9(2)(d)", quote: "Sub–regulations (3), (4), (5), (6), (7), (8), (9), (12), (13)", ...NEW } },
  { when: is("service", "prim"), why: "PRIM has its own minimum.", source: { doc: "REG-2026", paragraph: "29(2)(f)", quote: "Sub–regulations (3), (17) and (20) of Regulation 16", ...NEW } },
];

const OFFSHORE_CONTRACT: readonly Exception[] = [
  { when: is("service", "offshore"), why: offshoreWhy, source: { doc: "REG-2020", paragraph: "20(i)", quote: "sub-regulation (1), (2), (3) and (4) of Regulation 22", ...OLD } },
  { when: is("service", "offshore"), why: offshoreWhy, source: { doc: "REG-2026", paragraph: "9(2)(a), (b) and (i)", quote: "a. Clauses (a) and (b) of Regulation 15(1); b. Regulation 15(2)", ...NEW } },
];

const NOT_COVERED = { doc: "MC-2025", paragraph: "3.7.1", quote: "shall not be applicable for advisory portfolio management services, co-investment portfolio management services and for client categories who in turn manage funds under government mandates" } as const;
const NOT_FOR_THESE: readonly Exception[] = [
  { when: is("service", "advice"), why: "This rule does not apply to advice. Tell the client about the conflict of interest and the credit rating instead (Master Circular 3.7.2).", source: NOT_COVERED },
  { when: is("service", "co-investment"), why: "This rule does not apply to co-investment.", source: NOT_COVERED },
  { when: is("special-client", "yes"), why: "This rule does not apply to clients that manage money under a government mandate or are set up by their own Act.", source: NOT_COVERED },
];
const LIMIT_EXCEPTIONS: readonly Exception[] = [
  ...NOT_FOR_THESE,
  { when: is("service", "offshore"), why: offshoreWhy, source: { doc: "REG-2026", paragraph: "9(2)(e)", quote: "e. Regulation 17(1), 17(2)(a)(iv), 17(4)(a)(i)", ...NEW } },
  { when: is("security", "fund"), why: "SEBI leaves mutual fund units out of these limits.", source: { doc: "MC-2025", paragraph: "3.4.3", quote: "and not to any investments in the Mutual Funds" } },
];

const NO_FEE_RULES: Exception = { when: is("service", "co-investment"), why: "The Master Circular lifts its rules on fees for co-investment.", source: { doc: "MC-2025", paragraph: "6.1.3.5", quote: "The provisions with respect to fees and charges shall not be applicable to Co-investment services" } };
const NO_MARK: Exception = { when: is("service", "advice"), why: "The high water mark does not apply to advice.", source: { doc: "MC-2025", paragraph: "6.1.3.8", quote: "High Water Mark shall be applicable for discretionary and non- discretionary services and not for advisory services" } };

/* ── parts used by several rules ─────────────────────────────────────── */

const RELATED = is("related", "yes");
const SHARES_OR_DEBT = is("security", "shares", "debt");
const AT_PURCHASE: LabSource = { doc: "REG-2020", paragraph: "24(3A) and (3B)", quote: "shall be applicable at the client level at the time of making investments by the portfolio managers", ...OLD };
const AT_CLIENT_LEVEL: LabSource = { doc: "REG-2026", paragraph: "17(1)(h)", quote: "shall ensure compliance with prudential limits as specified by the Board at the client level", ...NEW };
const FIRST_PAYMENT: LabSource = { doc: "MC-2025", paragraph: "2.5.1.1", quote: "the first single lump- sum investment amount received as funds or securities from clients should not be less than" };

const underMinimum = (limit: FactId): Pick<LabRule, "broken" | "unclear"> => {
  const under: Cond = { less: ["amount", { fact: limit }] };
  return {
    broken: { all: [is("payment", "first", "renewal"), under] },
    unclear: [
      { when: { all: [is("payment", "top-up"), under] }, question: 38 },
      { when: { all: [is("payment", "transfer"), under] }, question: 41 },
    ],
  };
};
const over = (held: "held-company" | "held-group" | "held-all", limit: FactId): Cond => ({
  more: [{ sum: [held, "buying"] }, { percent: { fact: limit }, of: "assets" }],
});
const heldOver = (held: "held-company" | "held-group" | "held-all", limit: FactId): Cond => ({ more: [held, { percent: { fact: limit }, of: "assets" }] });
const OVER_NOW: Cond = { any: [heldOver("held-company", "related-one"), heldOver("held-group", "related-several"), heldOver("held-all", "related-all")] };
const REBALANCE: LabSource = { doc: "MC-2025", paragraph: "3.5.7", quote: "a rebalancing of the portfolio shall be completed by Portfolio Managers within a period of 90 [calendar]" };
const WAIVER: LabSource = { doc: "MC-2025", paragraph: "3.5.7", quote: "the client may give an informed, prior positive consent to the Portfolio Manager for waiver from the rebalancing of the portfolio to rectify any passive breach" };
const BEFORE_2020: Cond = { before: ["invested-on", { fact: "regs-2020-start" }] };
const BEFORE_2022: Cond = { before: ["invested-on", { fact: "limits-2022-start" }] };
const OVER_ONE: Cond = { more: ["share-held", { fact: "related-one" }] };
const LEFT = { minus: ["value", "take-out"] } as const;
const NO_LOAD: Cond = is("load-year", "later");
const loadOver = (year: string, limit: FactId): Cond => ({ all: [is("load-year", year), { more: ["load-percent", { fact: limit }] }] });
/** money in a liquid fund, in the words of the circular and of the new Regulations */
const IN_LIQUID_FUND: LabSource = { doc: "MC-2025", paragraph: "2.2.3", quote: "any short term deployment of funds in Liquid Mutual Funds for the purpose of cash management shall be maintained on the lines as per paragraph 2.2.2" };
const FUND_NOT_APART: LabSource = { doc: "REG-2026", paragraph: "17(3)(f)", quote: "shall not apply to short term deployment of client’s funds by the portfolio manager in liquid mutual funds for the purpose of cash management", ...NEW };
const RENEWED: readonly LabSource[] = [
  { doc: "REG-2020", paragraph: "24(1)(b)", quote: "Any renewal of portfolio on maturity of the initial period shall be deemed as a fresh placement", ...OLD },
  { doc: "REG-2026", paragraph: "16(6)", quote: "Any renewal of portfolio on maturity of the initial period of agreement shall be deemed as a fresh investment", ...NEW },
];

/* ── the rules ───────────────────────────────────────────────────────── */

export const RAW_RULES: readonly LabRule[] = [
  /* ── money from a client ── */
  {
    id: "minimum-2020",
    subject: "minimum",
    name: "Smallest amount from a client",
    says: "A new client's first payment, or a renewal, must be at least {minimum-investment-2020}, in one payment.",
    fix: "Take nothing until the client can pay the full amount in one payment.",
    duty: "minimum-investment",
    strength: "rule",
    ...OLD,
    sources: [of("minimum-investment-2020"), { doc: "REG-2020", paragraph: "24(1)(b)", quote: "Any renewal of portfolio on maturity of the initial period shall be deemed as a fresh placement" }, FIRST_PAYMENT],
    exceptions: NO_MINIMUM,
    ...underMinimum("minimum-investment-2020"),
  },
  {
    id: "minimum-2026",
    subject: "minimum",
    name: "Smallest amount from a client",
    says: "Do not accept less than {minimum-investment} from a client. A renewal counts as a new investment.",
    fix: "Take nothing until the client can pay the full amount in one payment.",
    duty: "minimum-investment",
    strength: "rule",
    ...NEW,
    sources: [of("minimum-investment"), { doc: "REG-2026", paragraph: "16(6)", quote: "Any renewal of portfolio on maturity of the initial period of agreement shall be deemed as a fresh investment" }, FIRST_PAYMENT],
    exceptions: NO_MINIMUM,
    ...underMinimum("minimum-investment"),
  },
  {
    id: "minimum-prim",
    subject: "minimum",
    name: "Smallest amount for PRIM",
    says: "For PRIM, do not accept less than {prim-minimum} from a client. A renewal counts as a new investment.",
    fix: "Take nothing until the client can pay the full amount in one payment.",
    duty: "prim",
    strength: "rule",
    ...NEW,
    sources: [of("prim-minimum"), { doc: "REG-2026", paragraph: "33(2)", quote: "Any renewal of portfolio on maturity of the initial period of agreement shall be deemed as a fresh investment" }],
    about: is("service", "prim"),
    ...underMinimum("prim-minimum"),
  },
  {
    id: "old-minimum-2020",
    subject: "old-minimum",
    name: "Old investments below the minimum",
    says: "An investment made before {regs-2020-start} may stay below {minimum-investment-2020} until it matures.",
    fix: "Nothing to put right.",
    duty: "minimum-investment-old-clients",
    strength: "rule",
    ...OLD,
    sources: [{ doc: "REG-2020", paragraph: "23(2), last proviso", quote: "may continue as such till maturity of the investment or as specified by the Board" }],
    about: BEFORE_2020,
    broken: NEVER,
  },
  {
    id: "old-minimum-2026",
    subject: "old-minimum",
    name: "Old investments below the minimum",
    says: "An investment made before {regs-2020-start} must reach {minimum-investment} within {minimum-investment-old-clients.period} of {regs-2026-start}.",
    fix: "Ask the client to add money, or to close the account.",
    duty: "minimum-investment-old-clients",
    strength: "rule",
    ...NEW,
    sources: [{ doc: "REG-2026", paragraph: "16(5)", quote: "comply with minimum investment amount as specified in sub–regulation (3) within twelve months from commencement of these regulation" }],
    about: BEFORE_2020,
    exceptions: NO_MINIMUM,
    broken: { all: [{ less: ["first-invested", { fact: "minimum-investment" }] }, { less: ["value-now", { fact: "minimum-investment" }] }] },
    unclear: [{ when: { any: [{ less: ["first-invested", { fact: "minimum-investment" }] }, { less: ["value-now", { fact: "minimum-investment" }] }] }, question: 12 }],
    extraTime: { duty: "minimum-investment-old-clients" },
  },

  /* ── money back to a client ── */
  {
    id: "payout-leaves-minimum",
    subject: "withdrawal",
    name: "What must stay after a part payout",
    says: "SEBI's questions and answers say that {minimum-after-payout} must stay when a client takes out part of the money.",
    fix: "Pay out less, or let the client close the whole account.",
    duty: "minimum-investment",
    strength: "guidance",
    question: 37,
    sources: [of("minimum-after-payout"), { doc: "PMS-FAQ-2020", paragraph: "Question 11", quote: "the value of investment in the portfolio after such withdrawal shall not be less than the applicable minimum investment amount" }],
    about: is("closing", "no"),
    exceptions: NO_MINIMUM,
    broken: { less: [LEFT, { fact: "minimum-after-payout" }] },
  },
  {
    id: "payout-leaves-minimum-prim",
    subject: "withdrawal",
    name: "What must stay after a part payout from PRIM",
    says: "No source says what must stay in a PRIM account after a part payout. The minimum to join is {prim-minimum}.",
    fix: "Pay out less, or let the client close the whole account.",
    duty: "prim",
    strength: "guidance",
    question: 37,
    ...NEW,
    sources: [of("prim-minimum")],
    about: { all: [is("closing", "no"), is("service", "prim")] },
    broken: { less: [LEFT, { fact: "prim-minimum" }] },
  },

  /* ── the agreement ── */
  {
    id: "agreement-first",
    subject: "agreement",
    name: "Signed agreement first",
    says: "Sign a written agreement with the client before you start to manage their money.",
    fix: "Wait until the client has signed.",
    duty: "before-client-signs",
    strength: "rule",
    sources: [
      { doc: "REG-2020", paragraph: "22(1)", quote: "before taking up an assignment of management of funds and portfolio on behalf of a client, enter into an agreement in writing", ...OLD },
      { doc: "REG-2026", paragraph: "15(1)(a)", quote: "Prior to taking up an assignment of management of funds and portfolio on behalf of a client", ...NEW },
    ],
    exceptions: OFFSHORE_CONTRACT,
    broken: is("agreement-signed", "no"),
  },
  {
    id: "document-first",
    subject: "agreement",
    name: "Disclosure Document before signing",
    says: "Give the client the Disclosure Document before they sign the agreement.",
    fix: "Give the client the Disclosure Document, then let them sign.",
    duty: "before-client-signs",
    strength: "rule",
    sources: [
      { doc: "REG-2020", paragraph: "22(3)", quote: "shall provide to the client, the Disclosure Document, in the format as may be specified by the Board, along with a certificate in Form C as specified in Schedule I, prior to entering into an agreement", ...OLD },
      { doc: "REG-2026", paragraph: "15(2)(a)", quote: "Prior to entering into an agreement with client as referred in sub–regulation (1), the portfolio manager shall provide to the client a Disclosure Document", ...NEW },
    ],
    exceptions: OFFSHORE_CONTRACT,
    broken: is("document-given", "no"),
  },
  {
    id: "contents-2020",
    subject: "contents",
    name: "What the agreement must contain",
    says: "The agreement must have everything in Schedule IV and in regulation 22(2).",
    fix: "Add what is missing and let the client sign again.",
    duty: "client-agreement",
    strength: "rule",
    ...OLD,
    sources: [{ doc: "REG-2020", paragraph: "22(1) and 22(2)", quote: "The agreement between the portfolio manager and the client shall, inter alia, include the following" }],
    exceptions: [
      ...OFFSHORE_CONTRACT,
      { when: { all: [is("contents-complete", "schedule-missing"), is("large-accredited", "yes")] }, why: "Schedule IV does not bind an agreement with a large value accredited investor. Regulation 22(2) does.", source: { doc: "REG-2020", paragraph: "22(1), proviso", quote: "the contents of agreement specified under Schedule IV of these regulations shall not apply to the agreement between the portfolio managers and the large value accredited investors" } },
    ],
    broken: is("contents-complete", "no", "schedule-missing"),
  },
  {
    id: "contents-2026",
    subject: "contents",
    name: "What the agreement must contain",
    says: "The agreement must have everything in the Third Schedule.",
    fix: "Add what is missing and let the client sign again.",
    duty: "client-agreement",
    strength: "rule",
    ...NEW,
    sources: [{ doc: "REG-2026", paragraph: "15(1)(a)", quote: "containing the details as specified in Third Schedule" }],
    exceptions: [
      ...OFFSHORE_CONTRACT,
      { when: is("large-accredited", "yes"), why: "The list does not bind an agreement with a large value accredited investor.", source: { doc: "REG-2026", paragraph: "15(1)(b)", quote: "shall not apply to the agreement between the portfolio managers and the large value accredited investors" } },
    ],
    broken: is("contents-complete", "no", "schedule-missing"),
  },

  /* ── fees ── */
  {
    id: "fee-regulation",
    subject: "fee",
    name: "No up-front fee (Regulations)",
    says: "Charge no up-front fee, directly or indirectly.",
    fix: "Charge the fee after the period it covers.",
    duty: "fee-limits",
    strength: "rule",
    sources: [
      { doc: "REG-2020", paragraph: "22(11), proviso", quote: "no up-front fees shall be charged by the portfolio manager directly or in-directly to the clients", ...OLD },
      { doc: "REG-2026", paragraph: "15(3)(b)", quote: "shall not charge, directly or indirectly, any up–front fees from the clients", ...NEW },
    ],
    exceptions: [{ when: is("service", "offshore"), why: offshoreWhy, source: { doc: "REG-2026", paragraph: "9(2)(c)", quote: "c. Regulation 15(3)", ...NEW } }],
    broken: is("fee-when", "before-service"),
    unclear: [{ when: is("fee-when", "start-of-period"), question: 39 }],
  },
  {
    id: "fee-circular",
    subject: "fee",
    name: "No up-front fee (Master Circular)",
    says: "Charge no up-front fee, directly or indirectly.",
    fix: "Charge the fee after the period it covers.",
    duty: "fee-limits",
    strength: "rule",
    sources: [{ doc: "MC-2025", paragraph: "6.1.3.1", quote: "no upfront fees shall be charged by the Portfolio Managers, either directly or indirectly, to the clients" }],
    exceptions: [
      { when: is("service", "co-investment"), why: "The Master Circular lifts its rules on fees for co-investment.", source: { doc: "MC-2025", paragraph: "6.1.3.5", quote: "The provisions with respect to fees and charges shall not be applicable to Co-investment services" } },
      { when: is("service", "offshore"), why: offshoreWhy, source: { doc: "REG-2026", paragraph: "9(2)(c)", quote: "c. Regulation 15(3)", ...NEW } },
    ],
    broken: is("fee-when", "before-service"),
    unclear: [{ when: is("fee-when", "start-of-period"), question: 39 }],
  },

  {
    id: "performance-mark",
    subject: "performance-fee",
    name: "Performance fee only above the high water mark",
    says: "Charge a performance fee only on value above the highest value reached before.",
    fix: "Charge no performance fee until the account passes its old high.",
    duty: "fee-limits",
    strength: "rule",
    sources: [{ doc: "MC-2025", paragraph: "6.1.3.6", quote: "shall charge performance based fee only on increase in portfolio value in excess of the previously achieved high water mark" }, ...RENEWED],
    exceptions: [NO_FEE_RULES, NO_MARK],
    broken: { more: ["fee-gain", { minus: ["fee-value", "mark-term"] }] },
    unclear: [{ when: { more: ["fee-gain", { minus: ["fee-value", "mark-ever"] }] }, question: 49 }],
  },
  {
    id: "performance-added-money",
    subject: "performance-fee",
    name: "No performance fee on money the client added",
    says: "When a client adds or takes out money, adjust the high water mark before you charge a performance fee.",
    fix: "Raise the mark by the money that came in, then work out the fee again.",
    duty: "fee-limits",
    strength: "rule",
    sources: [{ doc: "MC-2025", paragraph: "6.1.3.9", quote: "performance fees may be charged after appropriately adjusting the high water mark on proportionate basis" }],
    exceptions: [NO_FEE_RULES, NO_MARK],
    broken: is("added-as-gain", "yes"),
  },
  {
    id: "exit-load-limits",
    subject: "exit-charge",
    name: "Limits on exit load",
    says: "Charge at most {exit-load-first} in the first year, {exit-load-second} in the second and {exit-load-third} in the third. After {exit-load-ends}, charge nothing.",
    fix: "Lower the exit load to the limit for that year, or drop it.",
    duty: "exit-load",
    strength: "rule",
    sources: [of("exit-load-first"), of("exit-load-second"), of("exit-load-third"), of("exit-load-ends"), ...RENEWED],
    exceptions: [
      { when: is("service", "co-investment"), why: "The limits on exit load do not apply to co-investment.", source: { doc: "MC-2025", paragraph: "6.1.4.2", quote: "shall not be applicable to Co-investment services" } },
      { when: is("large-accredited", "yes"), why: "A large value accredited investor agrees its own exit load.", source: { doc: "MC-2025", paragraph: "6.1.5", quote: "In case of large value accredited investors, the quantum and manner of exit load applicable to the client of the Portfolio Manager shall be governed through bilaterally negotiated contractual terms" } },
    ],
    broken: { any: [loadOver("first", "exit-load-first"), loadOver("second", "exit-load-second"), loadOver("third", "exit-load-third"), NO_LOAD] },
    unclear: [{ when: is("load-year-joined", "later"), question: 49 }],
  },
  {
    id: "associate-charges",
    subject: "own-charges",
    name: "Share of charges for one associate",
    says: "Your firm, or one associate, may get at most {associate-charges-cap} of the year's charges for one service.",
    fix: "Give more of the work to firms outside your group.",
    duty: "fee-limits",
    strength: "rule",
    sources: [of("associate-charges-cap")],
    exceptions: [NO_FEE_RULES],
    broken: { more: ["paid-associate", { percent: { fact: "associate-charges-cap" }, of: "service-charges" }] },
  },
  {
    id: "associate-rate",
    subject: "own-charges",
    name: "Associates may not be dearer",
    says: "Never pay your firm or an associate a higher rate than others get for the same service.",
    fix: "Bring the rate down, and give the client the difference back.",
    duty: "fee-limits",
    strength: "rule",
    sources: [{ doc: "MC-2025", paragraph: "6.1.3.4", quote: "shall not be at rates more than that paid to the non- associates providing the same service" }],
    exceptions: [NO_FEE_RULES],
    broken: is("associate-rate", "higher"),
  },
  {
    id: "own-benefit",
    subject: "own-charges",
    name: "No benefit from client money",
    says: "Take no benefit out of the client's money. It is not clear whether two fees on the same money are such a benefit.",
    fix: "Take one fee only.",
    duty: "fee-limits",
    strength: "rule",
    sources: [
      { doc: "REG-2020", paragraph: "23(7)", quote: "shall not derive any direct or indirect benefit out of the client's funds or securities", ...OLD },
      { doc: "REG-2026", paragraph: "16(11)", quote: "shall not derive any undue benefit, directly or indirectly, out of the client's funds or securities", ...NEW },
    ],
    broken: NEVER,
    unclear: [{ when: is("two-fees", "yes"), question: 50 }],
  },

  /* ── client money ── */
  {
    id: "own-money-apart",
    subject: "client-money",
    name: "Client money apart from the firm's own (Regulations)",
    says: "Keep each client's money and securities apart from your firm's own.",
    fix: "Move the firm's money out today, and record it.",
    duty: "client-money-separate",
    strength: "rule",
    sources: [
      { doc: "REG-2020", paragraph: "24(14)", quote: "shall segregate each clients' funds and portfolio of securities and keep them separately from his own funds and securities", ...OLD },
      { doc: "REG-2026", paragraph: "17(3)(e)", quote: "shall segregate each clients' funds and portfolio of securities and keep them separately from its own funds and securities", ...NEW },
    ],
    exceptions: [{ when: is("kept-in", "liquid-fund"), why: "The 2026 Regulations lift this for short-term money in liquid funds.", question: 51, against: "waiting-money", source: FUND_NOT_APART }],
    broken: is("kept-with", "firm"),
  },
  {
    id: "waiting-money",
    subject: "client-money",
    name: "Money that waits in a liquid fund (Master Circular)",
    says: "Client money may wait in a liquid fund for a short term, kept apart like the clients' bank account.",
    fix: "Use a liquid fund account for client money only, and invest or return what has waited too long.",
    duty: "client-money-separate",
    strength: "rule",
    sources: [IN_LIQUID_FUND, FUND_NOT_APART],
    about: is("kept-in", "liquid-fund"),
    broken: is("kept-with", "firm"),
    unclear: [{ when: is("waited", "quarter"), question: 52 }],
  },
  {
    id: "one-client-for-another",
    subject: "client-money",
    name: "One client's money never pays for another",
    says: "Never use one client's money for another client, not even for a day.",
    fix: "Pay from the client's own money, or wait until it arrives.",
    duty: "client-money-separate",
    strength: "rule",
    sources: [{ doc: "MC-2025", paragraph: "2.2.2.2", quote: "Portfolio Managers shall not use the funds of one client for another client" }],
    broken: is("pays-for", "another"),
  },

  /* ── things that need the client's permission ── */
  {
    id: "lending-permission",
    subject: "permission",
    name: "Lending a client's securities",
    says: "Lend a client's securities only with the client's written permission.",
    fix: "Get the permission in writing first.",
    duty: "client-money-separate",
    strength: "rule",
    sources: [
      { doc: "REG-2020", paragraph: "24(16)", quote: "subject to authorization by the client in writing, participate in securities lending", ...OLD },
      { doc: "REG-2026", paragraph: "17(3)(g)", quote: "subject to authorization by the client in writing, participate in securities lending", ...NEW },
    ],
    about: is("permission-for", "lending"),
    broken: is("permission-how", "none"),
  },
  {
    id: "off-market-permission",
    subject: "permission",
    name: "Moving a client's securities off market",
    says: "Outside the listed reasons, move a client's securities off market only with the client's permission for that one move.",
    fix: "Ask the client about this move, and keep the answer.",
    duty: "order-allocation",
    strength: "rule",
    sources: [
      { doc: "REG-2020", paragraph: "24(13)(d)", quote: "with specific consent of the client for each transaction", ...OLD },
      { doc: "REG-2026", paragraph: "17(3)(d)(iv)", quote: "with specific consent of the client for each transaction", ...NEW },
    ],
    about: is("permission-for", "off-market"),
    broken: is("permission-how", "none", "general"),
  },
  {
    id: "new-terms",
    subject: "permission",
    name: "Changing the agreement",
    says: "Change no term of the agreement before the client agrees. Silence is not a yes.",
    fix: "Keep the old terms until the client agrees.",
    duty: "client-agreement",
    strength: "rule",
    sources: [
      { doc: "REG-2020", paragraph: "Schedule IV, 9", quote: "shall not change any terms of the agreement without prior consent of", ...OLD },
      { doc: "REG-2026", paragraph: "Third Schedule, 11", quote: "shall not change any terms of the agreement without prior consent of the client", ...NEW },
    ],
    about: is("permission-for", "new-terms"),
    exceptions: [
      ...OFFSHORE_CONTRACT,
      { when: is("large-accredited", "yes"), why: "The list of contents does not bind an agreement with a large value accredited investor.", source: { doc: "REG-2020", paragraph: "22(1), proviso", quote: "shall not apply to the agreement between the portfolio managers and the large value accredited investors", ...OLD } },
      { when: is("large-accredited", "yes"), why: "The list of contents does not bind an agreement with a large value accredited investor.", source: { doc: "REG-2026", paragraph: "15(1)(b)", quote: "shall not apply to the agreement between the portfolio managers and the large value accredited investors", ...NEW } },
    ],
    broken: is("permission-how", "none"),
  },

  /* ── buying securities of the firm's own group ── */
  {
    id: "consent-first",
    subject: "consent",
    name: "The client's consent first",
    says: "Get the client's consent, on SEBI's form, before you buy securities of a related party or associate.",
    fix: "Get the signed consent form first. If the client refuses, do not buy.",
    duty: "related-party-limits",
    strength: "rule",
    sources: [
      { doc: "MC-2025", paragraph: "3.5.1 and 3.5.6", quote: "shall obtain a one-time prior positive consent of client in the format specified at Annexure 3A" },
      { doc: "REG-2020", paragraph: "22(1A)", quote: "only after obtaining the prior consent of the client in such manner as may be specified by the Board", ...OLD },
      { doc: "REG-2026", paragraph: "15(1)(c)", quote: "only after obtaining the prior consent of the client in such manner as may be specified by the Board", ...NEW },
    ],
    about: RELATED,
    exceptions: NOT_FOR_THESE,
    broken: { all: [is("consent", "refused", "not-asked"), SHARES_OR_DEBT] },
    unclear: [{ when: { all: [is("consent", "refused", "not-asked"), is("security", "fund")] }, question: 42 }],
  },
  {
    id: "limit-company",
    subject: "limits",
    name: "Limit for one company of your group",
    says: "At most {related-one} of the client's assets in one related party or associate, for shares and for debt or hybrid separately.",
    fix: "Buy less of this company.",
    duty: "related-party-limits",
    strength: "rule",
    sources: [of("related-one"), AT_PURCHASE, AT_CLIENT_LEVEL],
    about: RELATED,
    exceptions: LIMIT_EXCEPTIONS,
    broken: over("held-company", "related-one"),
  },
  {
    id: "limit-group",
    subject: "limits",
    name: "Limit for several companies of your group",
    says: "At most {related-several} of the client's assets across several related parties or associates, for shares and for debt or hybrid separately.",
    fix: "Buy less, or first sell something else of your group.",
    duty: "related-party-limits",
    strength: "rule",
    sources: [of("related-several"), AT_PURCHASE, AT_CLIENT_LEVEL],
    about: RELATED,
    exceptions: LIMIT_EXCEPTIONS,
    broken: over("held-group", "related-several"),
  },
  {
    id: "limit-all",
    subject: "limits",
    name: "Limit for everything in your group",
    says: "At most {related-all} of the client's assets in securities of related parties and associates, all types together.",
    fix: "Buy less, or first sell something else of your group.",
    duty: "related-party-limits",
    strength: "rule",
    sources: [of("related-all"), AT_PURCHASE, AT_CLIENT_LEVEL],
    about: RELATED,
    exceptions: LIMIT_EXCEPTIONS,
    broken: over("held-all", "related-all"),
  },
  {
    id: "limit-own",
    subject: "limits",
    name: "The client's own lower limit",
    says: "If the client set a lower limit for your group, stay within it.",
    fix: "Buy less, or ask the client to change the limit in writing.",
    duty: "related-party-limits",
    strength: "rule",
    sources: [{ doc: "MC-2025", paragraph: "3.5.2", quote: "The client shall also have an option to specify a limit on investments in the securities of associates/related parties of respective Portfolio Manager, below the ceiling" }],
    about: { all: [RELATED, is("own-limit", "yes")] },
    exceptions: LIMIT_EXCEPTIONS,
    broken: { more: [{ sum: ["held-all", "buying"] }, { percent: "own-limit-percent", of: "assets" }] },
  },
  {
    id: "unrated",
    subject: "limits",
    name: "No unrated securities of your group",
    says: "Never buy unrated debt or hybrid securities of a related party or associate.",
    fix: "Do not buy it.",
    duty: "related-party-limits",
    strength: "rule",
    sources: [
      { doc: "REG-2020", paragraph: "24(3C)", quote: "shall not be allowed to invest clients’ funds in unrated securities of their related parties or their associates", ...OLD },
      { doc: "REG-2026", paragraph: "17(1)(i)", quote: "shall not be allowed to invest clients’ funds in unrated securities of its related parties or associates", ...NEW },
    ],
    about: RELATED,
    exceptions: LIMIT_EXCEPTIONS,
    broken: { all: [is("security", "debt"), is("rated", "no")] },
  },
  {
    id: "passive-limit-2020",
    subject: "passive-limits",
    name: "Back within the limits after a payout or a market move",
    says: "If the limits on your own group are passed without any act of yours, bring the portfolio back within {passive-breach.period}, unless the client has waived this.",
    fix: "Sell enough of your group to come back within the limits.",
    duty: "passive-breach",
    strength: "rule",
    ...OLD,
    sources: [REBALANCE, AT_PURCHASE],
    about: RELATED,
    exceptions: [...LIMIT_EXCEPTIONS, { when: is("waiver", "yes"), why: "The client has waived the return to the limits.", source: WAIVER }],
    broken: OVER_NOW,
  },
  {
    id: "passive-limit-2026",
    subject: "passive-limits",
    name: "Back within the limits after a payout or a market move",
    says: "If the limits on your own group are passed without any act of yours, bring the portfolio back within {passive-breach.period}. It is not clear whether the client can still waive this.",
    fix: "Sell enough of your group to come back within the limits.",
    duty: "passive-breach",
    strength: "rule",
    ...NEW,
    sources: [REBALANCE, WAIVER, AT_CLIENT_LEVEL],
    about: RELATED,
    exceptions: LIMIT_EXCEPTIONS,
    broken: { all: [is("waiver", "no"), OVER_NOW] },
    unclear: [{ when: { all: [is("waiver", "yes"), OVER_NOW] }, question: 44 }],
  },
  {
    id: "prim-only-funds",
    subject: "prim",
    name: "PRIM buys only mutual funds",
    says: "For PRIM clients, buy only direct plans of mutual funds in India.",
    fix: "Do not buy it for a PRIM client.",
    duty: "prim",
    strength: "rule",
    ...NEW,
    sources: [{ doc: "REG-2026", paragraph: "32", quote: "shall invest funds of the client only in direct plans of mutual funds in India" }],
    about: is("service", "prim"),
    broken: SHARES_OR_DEBT,
  },

  /* ── only in Rule Replay ── */
  {
    id: "change-2020",
    subject: "change-filing",
    name: "Material change in the Disclosure Document",
    says: "Tell SEBI and the clients within {material-change-current.period} of the change.",
    fix: "File and tell the clients now, and record why it was late.",
    duty: "material-change-current",
    strength: "rule",
    ...OLD,
    sources: [{ doc: "REG-2020", paragraph: "22(7)", quote: "shall file the disclosure document with the material change within 7 working days from the date of the change" }, of("material-change-2025")],
    broken: { any: [{ after: ["told-sebi-on", { due: "material-change-current", from: "changed-on" }] }, { after: ["told-clients-on", { due: "material-change-current", from: "changed-on" }] }] },
  },
  {
    id: "change-2026",
    subject: "change-filing",
    name: "Material change in the Disclosure Document",
    says: "Tell SEBI and the clients within {disclosure-document-change.period} of the change. An older circular still says {material-change-2025}.",
    fix: "File and tell the clients now, and record why it was late.",
    duty: "disclosure-document-change",
    strength: "rule",
    ...NEW,
    sources: [of("material-change-2026"), { doc: "REG-2026", paragraph: "15(2)(i)", quote: "shall disclose any material change in the Disclosure Document to the clients within fifteen calendar days of effecting the change" }, of("material-change-2025")],
    broken: { any: [{ after: ["told-sebi-on", { due: "disclosure-document-change", from: "changed-on" }] }, { after: ["told-clients-on", { due: "disclosure-document-change", from: "changed-on" }] }] },
    unclear: [{ when: { any: [{ after: ["told-sebi-on", { due: "disclosure-document-change", from: "changed-on", earliest: true }] }, { after: ["told-clients-on", { due: "disclosure-document-change", from: "changed-on", earliest: true }] }] }, question: 6 }],
  },
  {
    id: "yearly-document-2026",
    subject: "yearly-document",
    name: "Yearly update of the Disclosure Document",
    says: "Update, certify and file the Disclosure Document every year, within {disclosure-document-yearly.period} of the year end.",
    fix: "Update, certify and file it now.",
    duty: "disclosure-document-yearly",
    strength: "rule",
    ...NEW,
    sources: [{ doc: "REG-2026", paragraph: "15(2)(d), (e) and (g)", quote: "and every year within six months from the end of the financial year" }],
    broken: { after: ["yearly-filed-on", { next: "disclosure-document-yearly", after: "year-end" }] },
  },
  {
    id: "liquid-2026",
    subject: "liquid",
    name: "Liquid assets",
    says: "Keep at least {liquid-share} of the minimum net worth, that is {liquid-amount}, in liquid assets that are not pledged.",
    fix: "Move money into bank deposits, government securities or liquid funds, and free them from any pledge.",
    duty: "liquid-assets",
    strength: "rule",
    ...NEW,
    sources: [of("liquid-share"), { doc: "REG-2026", paragraph: "4(a)(iv)(d)", quote: "shall be required to comply with the requirement within twelve months from the commencement of these regulations" }],
    broken: { less: ["liquid-free", { percent: { fact: "liquid-share" }, of: { fact: "minimum-net-worth" } }] },
    extraTime: { duty: "liquid-assets" },
  },
  {
    id: "held-limits-2020",
    subject: "held-limits",
    name: "Old investments over the limit",
    says: "At most {related-one} of a client's assets in one company of your group, when you buy.",
    fix: "Bring the holding back within the limit.",
    duty: "old-investment-limits",
    strength: "rule",
    ...OLD,
    sources: [of("related-one"), AT_PURCHASE],
    exceptions: [{ when: BEFORE_2022, why: "The limit does not apply to investments made before {limits-2022-start}.", source: { doc: "REG-2020", paragraph: "24(3E), first proviso", quote: "shall not apply to investments made prior to the coming into force of the Securities and Exchange Board of India (Portfolio Managers) (Amendment) Regulations, 2022" } }],
    broken: OVER_ONE,
  },
  {
    id: "held-limits-2026",
    subject: "held-limits",
    name: "Old investments over the limit",
    says: "At most {related-one} of a client's assets in one company of your group. Investments made before {regs-2020-start} get {old-investment-limits.period} to come within it.",
    fix: "Bring the holding back within the limit.",
    duty: "old-investment-limits",
    strength: "rule",
    ...NEW,
    sources: [of("related-one"), AT_CLIENT_LEVEL, { doc: "REG-2026", paragraph: "17(1)(l)", quote: "shall comply with the requirements provided in clause (h), (i) and (k) of this sub– regulation within thirty–six months" }],
    broken: { all: [OVER_ONE, { any: [BEFORE_2020, { not: BEFORE_2022 }] }] },
    unclear: [{ when: { all: [OVER_ONE, { not: BEFORE_2020 }, BEFORE_2022] }, question: 13 }],
    extraTime: { when: BEFORE_2020, duty: "old-investment-limits" },
  },
  ...AIF_LAB_RULES,
];

export const LAB_RULES: readonly LabRule[] = fillAll(RAW_RULES, filler(ALL_ITEMS));
