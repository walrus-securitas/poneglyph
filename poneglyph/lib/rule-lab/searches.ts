/* Loophole finder: what to search, as data. It holds no finding. The finder
   tries every sequence of these steps on the rules in rules.ts and reports
   those that pass and still miss the purpose. The purposes and controls are
   ours, not SEBI's. It is for closing gaps, never advice on avoiding rules. */
import { FACTS, type FactId } from "@/lib/compliance-calendar/facts";
import { filler } from "@/lib/compliance-calendar/prepare";
import type { ActionId } from "./actions";
import { factNumber } from "./check";
import type { CaseFacts, LabSource, Subject } from "./types";

export interface Step<S> {
  id: string;
  /** what happens. {amount} is filled in by the finder */
  says: string;
  /** how many units may be used; none for a step without an amount */
  amounts?: readonly number[];
  possible: (s: S, amount: number) => boolean;
  /** what is checked: an action of the Stop button, or one subject of the
      rules. None when no rule speaks of this step */
  asks?: ({ action: ActionId } | { subject: Subject }) & { facts: (s: S, amount: number) => CaseFacts };
  after: (s: S, amount: number) => S;
  /** an open question this step meets, when no rule speaks of it */
  meets?: (s: S) => number | null;
  /** our suggestion for closing the gap this step opens */
  control?: string;
  /** said when SEBI seems to have wanted it this way */
  intended?: string;
  sources?: readonly LabSource[];
}

export interface Search<S> {
  id: string;
  title: string;
  /** our interpretation */
  purpose: string;
  /** one unit of money, in rupees; none when no step has an amount */
  unit?: (s: S) => number;
  unitSays?: string;
  starts: readonly { id: string; says: string; state: S; from?: FactId }[];
  steps: readonly Step<S>[];
  maxSteps: number;
  /** a rule that must hold after every step */
  standing?: { subject: Subject; facts: (s: S) => CaseFacts };
  /** passes the rules, but misses the purpose */
  missed: (s: S) => boolean;
  /** what the end looks like. The finder writes the amounts */
  ends: (s: S) => { says: string; rupees: number; of?: number; percent?: number };
  notTried: string;
  /** paragraphs that were read because they might close a gap */
  related: readonly { says: string; source: LabSource }[];
}

/* ── the texts ───────────────────────────────────────────────────────── */

const T = {
  minimumPurpose: "Only clients who bring at least {minimum-investment} should be in a PMS ({prim-minimum} for PRIM), and that should still be true after they move money in or out. An account that only fell with the market does not count: SEBI says no top-up is needed then.",
  minimumNotTried: "Co-investment and offshore funds, because the minimum does not apply to them. Joint accounts, several accounts of one family, loans to the client, and amounts between the ones listed.",
  groupPurpose: "A client should not have more than {related-all} of their money with the firm's own group, in any form, because the firm gains from it.",
  groupNotTried: "Advice, co-investment, PRIM, offshore funds and government mandates. Price moves, unlisted securities, a client's own lower limit, and what the mutual fund itself holds in the group.",
  agreementFloor: "Write into the agreement how much must stay after a part payout. Refuse a payout below it, or let the client close the account.",
  transferCheck: "Value the account on the day it moves in. Below the minimum, ask for the rest before you accept it.",
  accreditationCheck: "Keep the end date of every certificate. Well before it, ask the client to renew it or to bring the account up to the minimum.",
  fundLimit: "Set your own limit that counts your group's mutual funds together with its shares and debt. Show the client the total.",
  payoutCheck: "Check your group's share after every payout, waiver or not. If it passes {related-all}, tell the client and ask if the waiver should still stand.",
  fundIntended: "SEBI leaves mutual funds out of these limits in so many words, so this may be what it wanted.",
  waiverIntended: "SEBI allows this waiver in so many words, so this may be what it wanted.",
  renewal: "A renewal counts as a new investment, so the minimum is checked again. That helps only when the agreement ends.",
  marketFall: "A fall in the market does not oblige the client to add money.",
  clientLimit: "The client may set a lower limit. That is up to the client, not to the firm.",
  consentForm: "The client must agree to the waiver in the consent form, so they are told about it.",
  records: "The firm must keep a record of the breach and of the waiver. A record does not bring the share down.",
  alerts: "The firm must have a system that warns it when a limit is passed. The rule does not say that a waived breach must be put right.",
  fundHolds: "SEBI lets a mutual fund put up to {fund-group-share} of its value in listed companies of its sponsor's group. So a client can own still more of the group through the fund.",
  directPlans: "Mutual funds may be bought only through direct plans, without distribution fees. That lowers the firm's gain, not the client's share in the group.",

  consentPurpose: "A client who does not agree to investments in the firm's own group should not end up with them. A client who agreed should be able to change their mind. And each yes should be for something the client was really asked.",
  consentNotTried: "Powers of attorney, joint holders, pressure to sign, and orders that the client gives. Waivers of the return to the limits are in the search on the firm's own group.",
  fundConsent: "Ask for the client's consent before you buy your own group's funds too.",
  adviceNo: "Keep the client's No when the account moves to advice. If you still name a company of your group, say so in writing each time.",
  adviceIntended: "SEBI leaves advice out of these rules in so many words, and the client decides about each trade. So this may be what it wanted.",
  groupGrows: "Check every portfolio when a company joins your group. Tell the clients who hold it, and ask those who said No whether you should sell.",
  consentBack: "Write down how a client can take the consent back. From that day buy nothing more in your group, and ask whether to sell what is there.",
  lendingForm: "Ask for lending on its own page: who may borrow, what the client earns, and how to stop it.",
  consentOnce: "The client must be offered a No on the form. The form says nothing about a later change of mind.",
  consentRecords: "The firm must keep the consent or the refusal on file. A record does not take the shares out of the account.",

  moneyPurpose: "Each client's money stays apart from the firm's own, never pays for another client, and is invested or given back soon.",
  moneyNotTried: "Margins for derivatives, one order for several clients, dividends, tax, fees taken from the account, offshore funds, and mistakes in the books.",
  fundAlone: "Open a liquid fund account for client money only. Never put your firm's money in it.",
  waitingLimit: "Set your own limit in days for money in a liquid fund. When it is reached, invest the money or ask the client.",
  dailyMatch: "The firm must match the clients' money with the bank account every day. That finds a mistake, but it sets no limit on waiting.",
  marginPolicy: "The firm must have a written policy on margins that does not hurt any client. It does not speak of waiting money.",

  feesPurpose: "A client should pay a performance fee only for a gain they have never had before, and no exit load after {exit-load-ends} with the firm.",
  feesNotTried: "The size of the fees, hurdle rates, a second account or another investment approach, several payments with their own dates, and co-investment.",
  renewalFees: "Write into the agreement that a renewal starts neither the high water mark nor the exit load years again.",
  oneMark: "Keep one high water mark for each client from the first payment on, and test every fee against it.",
  firstDate: "Count the exit load years from the day the client joined.",
  feeTool: "The fee calculator for clients must follow the high water mark. SEBI does not say what it must show after a renewal.",
  feePage: "The client must sign a page with all fees. That tells the client, but it does not stop the fee.",

  earningsPurpose: "The firm's group should not earn most of a client's costs, and should not take two fees on the same money.",
  earningsNotTried: "Office costs above the limit of {operating-cost-cap}, costs hidden in the brokerage, custody and demat charges, pay to distributors, and gifts.",
  groupTotal: "Set one limit for all your associates together, for each service. Show clients the total every year.",
  groupIntended: "SEBI's answer says in so many words that each associate broker has its own limit. So this may be what it wanted.",
  oneFee: "Leave your group's funds out of your fee, or give the client the fund's fee back. Show both fees on the client's fee page.",
  fundRule: "When a mutual fund buys another mutual fund, it may not charge a second fee. That rule binds mutual funds, not portfolio managers.",
  allAssets: "Fees are charged on all the client's assets. SEBI does not take the group's funds out of that amount.",
  conflict: "The Disclosure Document must show the conflicts of interest with the group. That tells the client, but it does not lower the cost.",

  aifPurpose: "An AIF spreads its investors' money, so that trouble in one company, or in one group of companies, cannot sink the scheme.",
  aifNotTried: "Category III and Angel Funds, large value funds, associates of the AIF, changes in value after the investment, and debt that a company of the group owes to another.",
  aifGroupLimit: "Set your own limit for a whole group of companies. Before each investment, add up what the scheme holds in the group, and tell investors when it is high.",
  aifIntended: "SEBI wrote the limit for each company and not for a group, so this may be what it wanted.",
  aifThroughFunds: "Money that goes in through another AIF counts towards the limit too. That closes one way round it, but not this one.",
  aifOwnGroup: "If the companies are the manager's or sponsor's own associates, investors must approve each investment. For any other group there is no such rule.",
} as const;
export const RAW_SEARCH_TEXTS: readonly string[] = Object.values(T);
const fill = filler([]);
const text = (k: keyof typeof T) => fill(T[k]);

const OLD = { until: "regs-2026-start" } as const;
const NEW = { from: "regs-2026-start" } as const;

/* ── search 1: the minimum ───────────────────────────────────────────── */

interface Account {
  service: "discretionary" | "prim";
  min: number;
  accredited: boolean;
  open: boolean;
  value: number;
  /** paid in minus taken out */
  net: number;
  /** what the account held when the client last moved money, or when the exemption ended */
  left: number;
}

/** the smallest amount tried is a part of the minimum */
const PARTS_OF_MINIMUM = 2;
const TIMES = [1, 2, 3, 4] as const;

const account = (service: Account["service"], min: number, accredited: boolean): Account => ({ service, min, accredited, open: false, value: 0, net: 0, left: 0 });
const investor = (s: Account): CaseFacts => ({ service: s.service, accredited: s.accredited ? "yes" : "no", "accredited-terms": s.accredited ? "yes" : "" });
const paysIn = (payment: string) => ({ action: "accept" as const, facts: (s: Account, amount: number): CaseFacts => ({ ...investor(s), payment, amount }) });
const moved = (s: Account, by: number): Account => ({ ...s, open: true, value: s.value + by, net: s.net + by, left: s.value + by });

const MINIMUM: Search<Account> = {
  id: "minimum",
  title: "The smallest investment",
  purpose: text("minimumPurpose"),
  unit: (s) => s.min / PARTS_OF_MINIMUM,
  unitSays: "half the minimum",
  maxSteps: 4,
  starts: [
    { id: "ordinary", says: "An ordinary client", state: account("discretionary", factNumber("minimum-investment"), false) },
    { id: "accredited", says: "An accredited investor who has agreed to a smaller amount", state: account("discretionary", factNumber("minimum-investment"), true) },
    { id: "prim", says: "A client of the mutual-fund-only service (PRIM)", state: account("prim", factNumber("prim-minimum"), false), from: "regs-2026-start" },
  ],
  steps: [
    { id: "join", says: "A new client pays {amount}", amounts: TIMES, possible: (s) => !s.open, asks: paysIn("first"), after: moved },
    {
      id: "transfer", says: "An account of {amount} moves in from another firm", amounts: TIMES, possible: (s) => !s.open, asks: paysIn("transfer"), after: moved,
      control: text("transferCheck"),
      sources: [{ doc: "TRANSFER-NOTE", paragraph: "Row 2", quote: "the existing folios of the clients can be transferred, subject to the compliance with the Regulation 23(2) and 24 (1)(b)" }],
    },
    { id: "add", says: "The client adds {amount}", amounts: TIMES, possible: (s) => s.open, asks: paysIn("top-up"), after: moved },
    {
      id: "payout", says: "The client takes out {amount}", amounts: TIMES, possible: (s, a) => s.open && a < s.value,
      asks: { action: "payout", facts: (s, a) => ({ ...investor(s), closing: "no", value: s.value, "take-out": a }) },
      after: (s, a) => moved(s, -a),
      control: text("agreementFloor"),
      sources: [
        { doc: "PMS-FAQ-2024", paragraph: "Question 15", quote: "while ensuring that requisite minimum investment of INR 50 Lacs is maintained" },
        { doc: "REG-2020", paragraph: "22(2)(f)", quote: "terms for early withdrawal of funds or securities by the clients", ...OLD },
      ],
    },
    { id: "fall", says: "The market takes half of the value", possible: (s) => s.open, after: (s) => ({ ...s, value: s.value / 2 }) },
    { id: "rise", says: "The market doubles the value", possible: (s) => s.open, after: (s) => ({ ...s, value: s.value * 2 }) },
    {
      id: "accreditation-ends", says: "The client's accreditation ends", possible: (s) => s.open && s.accredited, after: (s) => ({ ...s, accredited: false, left: s.value }),
      meets: (s) => (s.value < s.min ? 40 : null),
      control: text("accreditationCheck"),
      sources: [{ doc: "ACCREDITED-2026", paragraph: "4.4", quote: "shall continue to be reckoned as an Accredited Investor for the remaining life of that scheme" }],
    },
  ],
  missed: (s) => s.open && !s.accredited && s.value < s.min && s.net < s.min && s.left < s.min,
  ends: (s) => ({ says: "An account without an exemption, below the minimum. It holds", rupees: s.value }),
  notTried: text("minimumNotTried"),
  related: [
    { says: text("renewal"), source: { doc: "REG-2020", paragraph: "24(1)(b)", quote: "Any renewal of portfolio on maturity of the initial period shall be deemed as a fresh placement", ...OLD } },
    { says: text("renewal"), source: { doc: "REG-2026", paragraph: "16(6)", quote: "Any renewal of portfolio on maturity of the initial period of agreement shall be deemed as a fresh investment", ...NEW } },
    { says: text("marketFall"), source: { doc: "PMS-FAQ-2024", paragraph: "Question 16", quote: "No, client is not required to maintain minimum investment of INR 50 lacs, if the portfolio value falls below it." } },
  ],
};

const share = (rupees: number, of: number) => ({ rupees, of, percent: Math.round((rupees / of) * 1000) / 10 });

/* ── search 2: the firm's own group ──────────────────────────────────── */

interface Holdings { waiver: boolean; assets: number; sharesA: number; sharesB: number; debtA: number; fund: number }

/** the client starts with this many times the minimum, so payouts stay above it */
const TIMES_MINIMUM = 4;
const START = factNumber("minimum-investment") * TIMES_MINIMUM;
const PARTS_OF_LIMIT = 3;
const PARTS_OF_LIMIT_AIF = 2;
const BUY = [1, 2, 3] as const;
const TWICE = [1, 2] as const;
const BUY_FUND = [2, 4, 8] as const;

const direct = (s: Holdings) => s.sharesA + s.sharesB + s.debtA;
const free = (s: Holdings) => s.assets - direct(s) - s.fund;
const CLIENT: CaseFacts = { service: "discretionary", related: "yes", consent: "given", "special-client": "no", "own-limit": "no" };
const buys = (security: "shares" | "debt" | "fund", held: (s: Holdings) => [company: number, group: number]) => ({
  action: "buy" as const,
  facts: (s: Holdings, buying: number): CaseFacts => ({
    ...CLIENT, security, rated: "yes", assets: s.assets, buying, "held-company": held(s)[0], "held-group": held(s)[1], "held-all": direct(s),
  }),
});
const canBuy = (s: Holdings, a: number) => a <= free(s);

const OWN_GROUP: Search<Holdings> = {
  id: "own-group",
  title: "Money in the firm's own group",
  purpose: text("groupPurpose"),
  unit: () => (START * factNumber("related-one")) / 100 / PARTS_OF_LIMIT,
  unitSays: "a third of the limit for one company, on the client's first assets",
  maxSteps: 4,
  starts: [
    { id: "no-waiver", says: "A client who agreed to investments in the firm's group", state: { waiver: false, assets: START, sharesA: 0, sharesB: 0, debtA: 0, fund: 0 } },
    { id: "waiver", says: "A client who agreed to investments in the firm's group and signed the waiver in the same form", state: { waiver: true, assets: START, sharesA: 0, sharesB: 0, debtA: 0, fund: 0 } },
  ],
  steps: [
    { id: "shares-a", says: "You buy shares of group company A for {amount}", amounts: BUY, possible: canBuy, asks: buys("shares", (s) => [s.sharesA, s.sharesA + s.sharesB]), after: (s, a) => ({ ...s, sharesA: s.sharesA + a }) },
    { id: "shares-b", says: "You buy shares of group company B for {amount}", amounts: BUY, possible: canBuy, asks: buys("shares", (s) => [s.sharesB, s.sharesA + s.sharesB]), after: (s, a) => ({ ...s, sharesB: s.sharesB + a }) },
    { id: "debt-a", says: "You buy rated debt of group company A for {amount}", amounts: BUY, possible: canBuy, asks: buys("debt", (s) => [s.debtA, s.debtA]), after: (s, a) => ({ ...s, debtA: s.debtA + a }) },
    {
      id: "fund", says: "You buy units of your group's mutual fund for {amount}", amounts: BUY_FUND, possible: canBuy, asks: buys("fund", () => [0, 0]), after: (s, a) => ({ ...s, fund: s.fund + a }),
      control: text("fundLimit"), intended: text("fundIntended"),
      sources: [{ doc: "MC-2025", paragraph: "3.4.3", quote: "and not to any investments in the Mutual Funds" }],
    },
    {
      id: "half-out", says: "The client takes out half of the money, all of it from outside your group", possible: (s) => s.assets / 2 <= free(s),
      asks: { action: "payout", facts: (s) => ({ service: "discretionary", accredited: "no", closing: "no", value: s.assets, "take-out": s.assets / 2 }) },
      after: (s) => ({ ...s, assets: s.assets / 2 }),
      control: text("payoutCheck"), intended: text("waiverIntended"),
      sources: [{ doc: "MC-2025", paragraph: "3.5.7", quote: "the client may give an informed, prior positive consent to the Portfolio Manager for waiver from the rebalancing of the portfolio to rectify any passive breach" }],
    },
  ],
  standing: {
    subject: "passive-limits",
    facts: (s) => ({
      ...CLIENT, security: "shares", waiver: s.waiver ? "yes" : "no", assets: s.assets,
      "held-company": Math.max(s.sharesA, s.sharesB, s.debtA), "held-group": Math.max(s.sharesA + s.sharesB, s.debtA), "held-all": direct(s),
    }),
  },
  missed: (s) => direct(s) + s.fund > (s.assets * factNumber("related-all")) / 100,
  ends: (s) => ({ says: "Money of this client in your own group:", ...share(direct(s) + s.fund, s.assets) }),
  notTried: text("groupNotTried"),
  related: [
    { says: text("clientLimit"), source: { doc: "MC-2025", paragraph: "3.5.2", quote: "The client shall also have an option to specify a limit on investments in the securities of associates/related parties of respective Portfolio Manager, below the ceiling" } },
    { says: text("consentForm"), source: { doc: "MC-2025", paragraph: "3.5.8", quote: "any waiver from the same shall also be obtained in the same document" } },
    { says: text("alerts"), source: { doc: "REG-2026", paragraph: "17(1)(j)", quote: "shall put in place an alert based system to monitor compliance with the prudential limits on investments", ...NEW } },
    { says: text("records"), source: { doc: "MC-2025", paragraph: "3.5.9", quote: "Waiver obtained from the client regarding rebalancing in the event of a passive breach of investment limits" } },
    { says: text("fundHolds"), source: FACTS["fund-group-share"].source },
    { says: text("directPlans"), source: { doc: "REG-2020", paragraph: "24(5) and (6)", quote: "Portfolio Managers may invest in units of Mutual Funds only through direct plan", ...OLD } },
    { says: text("directPlans"), source: { doc: "REG-2026", paragraph: "17(1)(g)", quote: "The portfolio manager may invest in mutual funds only through direct plans and shall not charge any kind of distribution related fees to the client", ...NEW } },
  ],
};

/* ── search 3: the client's consent ──────────────────────────────────── */

interface Consent { agrees: boolean; group: number; fund: number; lent: boolean }

const asClient = (s: Consent): CaseFacts => ({ consent: s.agrees ? "given" : "refused" });
const buysIf = (security: "shares" | "fund", service: string) => ({
  action: "buy" as const,
  facts: (s: Consent, buying: number): CaseFacts => ({
    ...CLIENT, ...asClient(s), service, security, rated: "yes", assets: START, buying, "held-company": s.group, "held-group": s.group, "held-all": s.group,
  }),
});
const permission = (what: string, how: string) => ({
  subject: "permission" as const,
  facts: (): CaseFacts => ({ service: "discretionary", "large-accredited": "no", "permission-for": what, "permission-how": how }),
});
const FEW = [1, 2] as const;
const same = <S>(s: S): S => s;

const CONSENT: Search<Consent> = {
  id: "consent",
  title: "The client's consent",
  purpose: text("consentPurpose"),
  unit: () => (START * factNumber("related-one")) / 100 / PARTS_OF_LIMIT,
  unitSays: "a third of the limit for one company, on the client's first assets",
  maxSteps: 3,
  starts: [
    { id: "no", says: "A client who said No to investments in the firm's group", state: { agrees: false, group: 0, fund: 0, lent: false } },
    { id: "yes", says: "A client who said Yes to investments in the firm's group", state: { agrees: true, group: 0, fund: 0, lent: false } },
  ],
  steps: [
    { id: "shares", says: "You buy shares of a group company for {amount}", amounts: FEW, possible: (s, a) => s.group + s.fund + a <= START, asks: buysIf("shares", "discretionary"), after: (s, a) => ({ ...s, group: s.group + a }) },
    {
      id: "fund", says: "You buy units of your group's mutual fund for {amount}", amounts: FEW, possible: (s, a) => s.group + s.fund + a <= START, asks: buysIf("fund", "discretionary"), after: (s, a) => ({ ...s, fund: s.fund + a }),
      control: text("fundConsent"),
      sources: [{ doc: "MC-2025", paragraph: "3.4.3", quote: "and not to any investments in the Mutual Funds" }],
    },
    {
      id: "advise", says: "You move the account to advice, and tell the client to buy shares of a group company for {amount}", amounts: FEW, possible: (s, a) => s.group + s.fund + a <= START, asks: buysIf("shares", "advice"), after: (s, a) => ({ ...s, group: s.group + a }),
      control: text("adviceNo"), intended: text("adviceIntended"),
      sources: [
        { doc: "MC-2025", paragraph: "3.7.1", quote: "shall not be applicable for advisory portfolio management services" },
        { doc: "MC-2025", paragraph: "3.7.2", quote: "shall make suitable disclosure to the client regarding conflict of interest with respect to investments in the securities of the" },
      ],
    },
    {
      id: "joins", says: "A company joins your group, and the client already holds its shares for {amount}", amounts: [1], possible: (s, a) => s.group + s.fund + a <= START, after: (s, a) => ({ ...s, group: s.group + a }),
      control: text("groupGrows"),
      sources: [{ doc: "MC-2025", paragraph: "3.5.6", quote: "shall not make any investments in the securities of associates/related parties without the prior consent of the client" }],
    },
    {
      id: "takes-back", says: "The client takes the consent back", possible: (s) => s.agrees, after: (s) => ({ ...s, agrees: false }),
      control: text("consentBack"),
      sources: [{ doc: "MC-2025", paragraph: "3.5.1", quote: "shall obtain a one-time prior positive consent of client in the format specified at Annexure 3A" }],
    },
    {
      id: "lend", says: "You lend the client's shares, on a general line in the agreement", possible: (s) => !s.lent, asks: permission("lending", "general"), after: (s) => ({ ...s, lent: true }),
      control: text("lendingForm"),
      sources: [
        { doc: "REG-2020", paragraph: "24(16)", quote: "subject to authorization by the client in writing, participate in securities lending", ...OLD },
        { doc: "REG-2026", paragraph: "17(3)(g)", quote: "subject to authorization by the client in writing, participate in securities lending", ...NEW },
      ],
    },
    { id: "lend-unasked", says: "You lend the client's shares without asking", possible: (s) => !s.lent, asks: permission("lending", "none"), after: (s) => ({ ...s, lent: true }) },
    { id: "off-market", says: "You move shares off market, on a general line in the agreement", possible: () => true, asks: permission("off-market", "general"), after: same },
    { id: "silence", says: "You change the agreement, and take the client's silence as a yes", possible: () => true, asks: permission("new-terms", "none"), after: same },
  ],
  missed: (s) => s.lent || (!s.agrees && s.group + s.fund > 0),
  ends: (s) => (s.lent ? { says: "Account whose shares may be lent although the client was never really asked:", rupees: START } : { says: "The client does not agree, and has in your group:", ...share(s.group + s.fund, START) }),
  notTried: text("consentNotTried"),
  related: [
    { says: text("consentOnce"), source: { doc: "MC-2025", paragraph: "3.5.2", quote: "The consent form shall have an option to indicate dissent" } },
    { says: text("consentRecords"), source: { doc: "MC-2025", paragraph: "3.5.9", quote: "Prior positive consent or dissent, as the case may be" } },
  ],
};

/* ── search 4: client money ──────────────────────────────────────────── */

interface Money { at: "coming" | "bank" | "fund" | "wrong"; firm: boolean; waited: boolean }

const money = (more: CaseFacts) => ({
  subject: "client-money" as const,
  facts: (s: Money): CaseFacts => ({ "kept-in": s.at === "fund" ? "liquid-fund" : "bank", "kept-with": s.firm ? "firm" : "clients", "pays-for": "own", waited: s.waited ? "quarter" : "days", ...more }),
});
const SHORT_TERM: readonly LabSource[] = [
  { doc: "MC-2025", paragraph: "2.2.3", quote: "any short term deployment of funds in Liquid Mutual Funds for the purpose of cash management shall be maintained on the lines as per paragraph 2.2.2" },
  { doc: "REG-2026", paragraph: "17(3)(f)", quote: "shall not apply to short term deployment of client’s funds by the portfolio manager in liquid mutual funds for the purpose of cash management", ...NEW },
];

const CLIENT_MONEY: Search<Money> = {
  id: "client-money",
  title: "Client money kept apart",
  purpose: text("moneyPurpose"),
  maxSteps: 3,
  starts: [{ id: "new", says: "A new client, whose money is on its way", state: { at: "coming", firm: false, waited: false } }],
  steps: [
    { id: "own-account", says: "The money comes into your firm's own bank account", possible: (s) => s.at === "coming", asks: money({ "kept-with": "firm" }), after: (s) => ({ ...s, at: "wrong" }) },
    { id: "bank", says: "The money comes into the bank account for clients", possible: (s) => s.at === "coming", asks: money({}), after: (s) => ({ ...s, at: "bank" }) },
    { id: "liquid", says: "You put the waiting money in a liquid fund", possible: (s) => s.at === "bank", asks: money({ "kept-in": "liquid-fund" }), after: (s) => ({ ...s, at: "fund" }) },
    { id: "other-trade", says: "The money pays for another client's purchase until the next day", possible: (s) => s.at === "bank" || s.at === "fund", asks: money({ "pays-for": "another" }), after: (s) => ({ ...s, at: "wrong" }) },
    {
      id: "firm-money", says: "Your firm puts its own money in the same liquid fund account", possible: (s) => s.at === "fund" && !s.firm, asks: money({ "kept-with": "firm" }), after: (s) => ({ ...s, firm: true }),
      control: text("fundAlone"), sources: SHORT_TERM,
    },
    {
      id: "quarter", says: "A quarter passes, and the money still waits in the fund", possible: (s) => s.at === "fund" && !s.waited, asks: money({ waited: "quarter" }), after: (s) => ({ ...s, waited: true }),
      control: text("waitingLimit"), sources: SHORT_TERM,
    },
  ],
  missed: (s) => s.firm || s.waited,
  ends: (s) => ({ says: s.firm ? "Client money mixed with the firm's own:" : "Client money that is neither invested nor given back:", rupees: factNumber("minimum-investment") }),
  notTried: text("moneyNotTried"),
  related: [
    { says: text("dailyMatch"), source: { doc: "MC-2025", paragraph: "2.2.2.4", quote: "shall reconcile the client-wise funds with the funds in the aforesaid bank account on daily basis" } },
    { says: text("marginPolicy"), source: { doc: "MC-2025", paragraph: "2.6.2.3", quote: "shall be segregated / placed from amongst various clients, without affecting the interest of any client" } },
  ],
};

/* ── search 5: performance fee and exit load ─────────────────────────── */

interface Fees {
  value: number;
  /** the high water mark, if a renewal starts it again */
  term: number;
  /** the high water mark since the client joined */
  ever: number;
  /** full years since the last renewal, and since the client joined */
  years: number;
  joined: number;
  /** last year's gain, until a fee or a renewal */
  last: number;
  /** the part of a fee's gain that lies below the old mark */
  again: number;
  /** an exit load taken after the last year in which one is allowed */
  late: number;
}

/** the limit for each year; after the last one there is none */
const LOADS = (["exit-load-first", "exit-load-second", "exit-load-third"] as const).map(factNumber);
const YEAR_NAMES = ["first", "second", "third"] as const;
const yearName = (years: number) => YEAR_NAMES[years] ?? "later";
const loadFor = (years: number) => LOADS[Math.min(years, LOADS.length - 1)];
const joined = (years: number): Fees => ({ value: START, term: START, ever: START, years, joined: years, last: 0, again: 0, late: 0 });
const aYear = (s: Fees, by: number): Fees => ({ ...s, value: s.value + by, years: s.years + 1, joined: s.joined + 1, last: by });
const overMark = (s: Fees) => s.value - s.term;
const performanceFee = (addedAsGain: "yes" | "no", gain: (s: Fees, added: number) => number) => ({
  subject: "performance-fee" as const,
  facts: (s: Fees, added: number): CaseFacts => ({ service: "discretionary", "fee-gain": gain(s, added), "fee-value": s.value + added, "mark-term": s.term, "mark-ever": s.ever, "added-as-gain": addedAsGain }),
});

const FEES: Search<Fees> = {
  id: "fees",
  title: "Performance fee and exit load",
  purpose: text("feesPurpose"),
  unit: () => START / TIMES_MINIMUM,
  unitSays: "the minimum investment",
  maxSteps: 4,
  starts: [
    { id: "new", says: "A client who has just joined", state: joined(0) },
    { id: "old", says: fill("A client who joined {exit-load-ends} ago"), state: joined(LOADS.length) },
  ],
  steps: [
    { id: "gain", says: "A year passes and the account gains {amount}", amounts: FEW, possible: () => true, after: (s, a) => aYear(s, a) },
    { id: "loss", says: "A year passes and the account loses {amount}", amounts: FEW, possible: (s, a) => a < s.value, after: (s, a) => aYear(s, -a) },
    {
      id: "renew", says: "The agreement ends and is renewed", possible: (s) => s.years > 0,
      asks: { action: "accept", facts: (s) => ({ service: "discretionary", accredited: "no", payment: "renewal", amount: s.value }) },
      after: (s) => ({ ...s, term: s.value, years: 0, last: 0 }),
      control: text("renewalFees"),
      sources: [
        { doc: "REG-2020", paragraph: "24(1)(b)", quote: "Any renewal of portfolio on maturity of the initial period shall be deemed as a fresh placement", ...OLD },
        { doc: "REG-2026", paragraph: "16(6)", quote: "Any renewal of portfolio on maturity of the initial period of agreement shall be deemed as a fresh investment", ...NEW },
      ],
    },
    {
      id: "fee", says: "You charge a performance fee", possible: (s) => overMark(s) > 0, asks: performanceFee("no", overMark),
      after: (s) => ({ ...s, again: Math.min(s.value, s.ever) - s.term, term: s.value, ever: Math.max(s.ever, s.value), last: 0 }),
      control: text("oneMark"),
      sources: [{ doc: "MC-2025", paragraph: "6.1.3.6", quote: "shall be computed on the basis of high water mark principle over the life of the investment" }],
    },
    { id: "fee-on-year", says: "You charge a performance fee on all of last year's gain, although the account is not that far above its old high", possible: (s) => s.last > 0 && s.last > overMark(s), asks: performanceFee("no", (s) => s.last), after: same },
    { id: "fee-on-deposit", says: "The client adds {amount}, and you charge a performance fee on it as if it was a gain", amounts: [1], possible: () => true, asks: performanceFee("yes", (_, added) => added), after: (s, a) => ({ ...s, value: s.value + a }) },
    {
      id: "exit", says: "The client takes out {amount} and you charge the exit load", amounts: [1], possible: (s, a) => a < s.value,
      asks: { subject: "exit-charge", facts: (s) => ({ service: "discretionary", "large-accredited": "no", "load-percent": loadFor(s.years), "load-year": yearName(s.years), "load-year-joined": yearName(s.joined) }) },
      /* the marks go down in proportion, as 6.1.3.9 asks */
      after: (s, a) => ({ ...s, value: s.value - a, term: (s.term * (s.value - a)) / s.value, ever: (s.ever * (s.value - a)) / s.value, last: 0, late: s.joined < LOADS.length ? 0 : (a * loadFor(s.years)) / 100 }),
      control: text("firstDate"),
      sources: [FACTS["exit-load-ends"].source],
    },
  ],
  missed: (s) => s.again > 0 || s.late > 0,
  ends: (s) => (s.late > 0 ? { says: fill("Exit charge although the client joined {exit-load-ends} ago or more:"), rupees: s.late } : { says: "Gain in the fee that only makes up an earlier loss:", rupees: s.again }),
  notTried: text("feesNotTried"),
  related: [
    { says: text("feeTool"), source: { doc: "MC-2025", paragraph: "6.1.3A.1", quote: "Such tool shall incorporate the high watermark principle, wherever applicable" } },
    { says: text("feePage"), source: { doc: "MC-2025", paragraph: "4.3.1", quote: "the client agreement shall contain a separate annexure which shall list all fees and charges payable to the portfolio" } },
  ],
};

/* ── search 6: what the firm's group earns ───────────────────────────── */

interface Earnings { a: number; b: number; c: number; fund: boolean; twice: boolean }

/** a year of broking charges, made up: as much as the limit on other running costs */
const BROKING = (START * factNumber("operating-cost-cap")) / 100;
const PARTS_OF_CAP = 2;
const MOST = 2;
const toGroup = (s: Earnings) => s.a + s.b + s.c;
const charges = (more: CaseFacts) => ({
  subject: "own-charges" as const,
  facts: (_: Earnings, paid: number): CaseFacts => ({ service: "discretionary", "service-charges": BROKING, "paid-associate": paid, "associate-rate": "same", "two-fees": "no", ...more }),
});
const broker = (id: "a" | "b" | "c"): Step<Earnings> => ({
  id: `broker-${id}`, says: `Group company ${id.toUpperCase()} works as broker for {amount}`, amounts: BUY, possible: (s) => s[id] === 0, asks: charges({}), after: (s, amount) => ({ ...s, [id]: amount }),
  control: text("groupTotal"), intended: text("groupIntended"),
  sources: id === "a" ? [
    { doc: "MC-2025", paragraph: "6.1.3.4", quote: "shall be capped at 20% by value per associate (including self) per service" },
    { doc: "PMS-FAQ-2024", paragraph: "Question 17", quote: "If Portfolio Manager uses multiple Stock Brokers who are its associates, then transaction through each associate Stock Broker are capped at 20%" },
  ] : [],
});

const OWN_EARNINGS: Search<Earnings> = {
  id: "own-earnings",
  title: "What your own group earns",
  purpose: text("earningsPurpose"),
  unit: () => (BROKING * factNumber("associate-charges-cap")) / 100 / PARTS_OF_CAP,
  unitSays: "half the limit for one associate, on made-up broking charges of one year",
  maxSteps: 3,
  starts: [{ id: "client", says: "A client who agreed to investments in the firm's group", state: { a: 0, b: 0, c: 0, fund: false, twice: false } }],
  steps: [
    broker("a"), broker("b"), broker("c"),
    { id: "dearer", says: "Group company A charges more than an outside broker", possible: () => true, asks: charges({ "associate-rate": "higher", "paid-associate": 0 }), after: same },
    { id: "put-in-fund", says: "You put part of the money in your group's mutual fund, which takes its own fee", possible: (s) => !s.fund, asks: { action: "buy", facts: () => ({ ...CLIENT, security: "fund" }) }, after: (s) => ({ ...s, fund: true }) },
    {
      id: "own-fee", says: "You charge your own fee on the money in your group's mutual fund too", possible: (s) => s.fund && !s.twice, asks: charges({ "two-fees": "yes", "paid-associate": 0 }), after: (s) => ({ ...s, twice: true }),
      control: text("oneFee"),
      sources: [
        { doc: "REG-2020", paragraph: "23(7)", quote: "shall not derive any direct or indirect benefit out of the client's funds or securities", ...OLD },
        { doc: "REG-2026", paragraph: "16(11)", quote: "shall not derive any undue benefit, directly or indirectly, out of the client's funds or securities", ...NEW },
      ],
    },
  ],
  missed: (s) => s.twice || toGroup(s) > BROKING / MOST,
  ends: (s) => (s.twice ? { says: "Client money on which your group takes two fees:", rupees: START / TIMES_MINIMUM } : { says: "Broking charges of the year that went to your own group:", ...share(toGroup(s), BROKING) }),
  notTried: text("earningsNotTried"),
  related: [
    { says: text("fundRule"), source: { doc: "MF-REGS-2026", paragraph: "Sixth Schedule, 3", quote: "A scheme may invest in another scheme under the same mutual fund or any other mutual fund without charging any fees" } },
    { says: text("allAssets"), source: { doc: "MC-2025", paragraph: "6.1.3.7", quote: "All fees and charges shall be levied on the actual amount of clients’ assets under management" } },
    { says: text("directPlans"), source: { doc: "REG-2026", paragraph: "17(1)(g)", quote: "The portfolio manager may invest in mutual funds only through direct plans and shall not charge any kind of distribution related fees to the client", ...NEW } },
    { says: text("conflict"), source: { doc: "REG-2026", paragraph: "15(2)(c)(iv)", quote: "details of conflicts of interest related to services offered by group companies or associates of the portfolio manager", ...NEW } },
  ],
};

/* ── for an AIF: money in one group of companies ─────────────────────── */

interface Fund { investable: number; a: number; b: number; c: number }

/** a made-up scheme of the smallest size that SEBI allows */
const SCHEME = factNumber("aif-corpus");
const inGroup = (s: Fund) => s.a + s.b + s.c;
const invests = (id: "a" | "b" | "c", says: string): Step<Fund> => ({
  id: `company-${id}`, says, amounts: TWICE, possible: (s, amount) => inGroup(s) + amount <= s.investable,
  asks: { action: "aif-invest", facts: (s, amount) => ({ "aif-kind": "aif-2", "aif-large": "no", "aif-related": "no", "aif-investable": s.investable, "aif-held": s[id], "aif-buying": amount }) },
  after: (s, amount) => ({ ...s, [id]: s[id] + amount }),
  control: text("aifGroupLimit"), intended: text("aifIntended"),
  sources: id === "a" ? [FACTS["aif-company-limit"].source, { doc: "AIF-REGS", paragraph: "2(1)(o)", quote: "means any company, special purpose vehicle or limited liability partnership or body corporate" }] : [],
});

const AIF_GROUP: Search<Fund> = {
  id: "aif-group",
  title: "AIF: Money in one group of companies",
  purpose: text("aifPurpose"),
  unit: (s) => (s.investable * factNumber("aif-company-limit")) / 100 / PARTS_OF_LIMIT_AIF,
  unitSays: "half the limit for one company",
  maxSteps: 4,
  starts: [{ id: "category-2", says: "A Category II scheme of the smallest size, with nothing invested yet", state: { investable: SCHEME, a: 0, b: 0, c: 0 } }],
  steps: [
    invests("a", "The scheme invests {amount} in company A of a group"),
    invests("b", "The scheme invests {amount} in company B of the same group"),
    invests("c", "The scheme invests {amount} in company C of the same group"),
  ],
  missed: (s) => inGroup(s) > s.investable / MOST,
  ends: (s) => ({ says: "Money of the scheme in one group:", ...share(inGroup(s), s.investable) }),
  notTried: text("aifNotTried"),
  related: [
    { says: text("aifThroughFunds"), source: { doc: "AIF-REGS", paragraph: "15(1)(c)", quote: "directly or through investment in the units of other Alternative Investment Funds" } },
    { says: text("aifOwnGroup"), source: FACTS["aif-associate-approval"].source },
  ],
};

/** The finder never looks inside a state, so its type can be left open here. */
export type AnySearch = Search<unknown>;
export const SEARCHES = [MINIMUM, OWN_GROUP, CONSENT, CLIENT_MONEY, FEES, OWN_EARNINGS] as unknown as readonly AnySearch[];
/** Shown only to a firm that runs an AIF. */
export const AIF_SEARCHES = [AIF_GROUP] as unknown as readonly AnySearch[];

/* ── purchase dates that no rule covers ──────────────────────────────── */

export const DATE_SEARCH = {
  subject: "held-limits",
  field: "invested-on",
  /** well before the first date in these rules */
  since: "2019-01-01",
  /** a share above any limit */
  facts: { "share-held": 100 },
  title: "Old investments in your own group, above the limit",
  control: "List every such investment with its purchase date. Bring it within the limit before the new Regulations start, or ask SEBI in writing.",
} as const satisfies { subject: Subject; field: string; since: string; facts: CaseFacts; title: string; control: string };
