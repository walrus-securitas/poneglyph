/* Stop button: the actions it can check, as data. The rules are in rules.ts. */
import { fillAll, filler } from "@/lib/compliance-calendar/prepare";
import { AIF_ACTIONS, AIF_EXAMPLES } from "./aif";
import type { CaseFacts, Cond, FieldId, Subject } from "./types";

export type ActionId = "accept" | "start" | "fee" | "buy" | "payout" | AifActionId;
type AifActionId = "aif-accept" | "aif-invest" | "aif-trade";
/** Shown only to a firm that runs an AIF. */
export const isAifAction = (id: ActionId): boolean => id.startsWith("aif-");

export interface Action {
  id: ActionId;
  title: string;
  /** the questions, in the order they are asked */
  fields: readonly FieldId[];
  subjects: readonly Subject[];
  /** other rules that matter for this action and are not tried here */
  notChecked: string;
  /** numbers that must fit together, or there is no answer */
  mustFit: readonly { check: Cond; otherwise: string }[];
}

export const RAW_ACTIONS: readonly Action[] = [
  {
    id: "accept",
    title: "Accept money or securities from a client",
    fields: ["service", "payment", "amount", "accredited", "accredited-terms"],
    subjects: ["minimum"],
    notChecked: "KYC, money-laundering checks and payments by someone other than the client.",
    mustFit: [],
  },
  {
    id: "start",
    title: "Start managing a client's money",
    fields: ["service", "agreement-signed", "document-given", "contents-complete", "large-accredited"],
    subjects: ["agreement", "contents"],
    notChecked: "KYC, the key terms document (MITC), the signed page of fees and the fee calculator.",
    mustFit: [],
  },
  {
    id: "fee",
    title: "Charge a fee",
    fields: ["service", "fee-when"],
    subjects: ["fee"],
    notChecked: "The size of the fee, performance fees, exit load, running costs and what the client's fee page says.",
    mustFit: [],
  },
  {
    id: "buy",
    title: "Buy a security for a client",
    fields: [
      "service", "security", "related", "rated", "consent", "special-client", "assets", "held-company", "held-group", "held-all",
      "buying", "own-limit", "own-limit-percent",
    ],
    subjects: ["consent", "limits", "prim"],
    notChecked: "Limits on unlisted securities and derivatives, credit grades below investment grade, insider trading rules, and the client's own restrictions.",
    mustFit: [
      { check: { not: { more: ["held-company", "held-group"] } }, otherwise: "One company cannot be more than your whole group of the same type." },
      { check: { not: { more: ["held-group", "held-all"] } }, otherwise: "One type cannot be more than all types together." },
      { check: { not: { more: ["held-all", "assets"] } }, otherwise: "The holdings in your group cannot be more than the client's total assets." },
    ],
  },
  {
    id: "payout",
    title: "Pay out part of a client's money",
    fields: ["service", "accredited", "accredited-terms", "closing", "value", "take-out"],
    subjects: ["withdrawal"],
    notChecked: "Exit load, taxes, payout times and who receives the money.",
    mustFit: [{ check: { not: { more: ["take-out", "value"] } }, otherwise: "The payout cannot be more than the account holds." }],
  },
  ...AIF_ACTIONS,
];

export const ACTIONS: readonly Action[] = fillAll(RAW_ACTIONS, filler([]));

/* ── made-up actions to try, as sample data ──────────────────────────── */

export interface Example { id: string; title: string; action: ActionId; answers: CaseFacts }

const LAKH = 100_000;

/** A small purchase of a listed company in the firm's own group. */
const OWN_GROUP_BUY: CaseFacts = {
  service: "discretionary", security: "shares", related: "yes", consent: "given", "special-client": "no", assets: 100 * LAKH,
  "held-company": 2 * LAKH, "held-group": 2 * LAKH, "held-all": 2 * LAKH, buying: 5 * LAKH, "own-limit": "no",
};

export const EXAMPLES: readonly Example[] = [
  { id: "small-client", title: "A new client brings too little", action: "accept", answers: { service: "discretionary", payment: "first", amount: 40 * LAKH, accredited: "no" } },
  { id: "no-agreement", title: "Managing before the agreement is signed", action: "start", answers: { service: "discretionary", "agreement-signed": "no", "document-given": "yes", "contents-complete": "yes", "large-accredited": "no" } },
  { id: "joining-fee", title: "A joining fee", action: "fee", answers: { service: "discretionary", "fee-when": "before-service" } },
  { id: "no-consent", title: "Shares in your own group, consent not asked", action: "buy", answers: { ...OWN_GROUP_BUY, consent: "not-asked" } },
  { id: "offshore-fee", title: "A joining fee from an offshore fund", action: "fee", answers: { service: "offshore", "fee-when": "before-service" } },
  { id: "consent-blank", title: "Shares in your own group, consent left blank", action: "buy", answers: { ...OWN_GROUP_BUY, consent: "" } },
  { id: "part-payout", title: "A payout that leaves too little", action: "payout", answers: { service: "discretionary", accredited: "no", closing: "no", value: 60 * LAKH, "take-out": 20 * LAKH } },
  { id: "large-client", title: "A new client brings enough", action: "accept", answers: { service: "discretionary", payment: "first", amount: 60 * LAKH, accredited: "no" } },
  ...AIF_EXAMPLES,
];
