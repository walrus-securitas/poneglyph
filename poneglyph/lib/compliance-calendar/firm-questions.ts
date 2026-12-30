/* Compliance Calendar: questions about the firm. Each one decides at least one
   item. "Not sure" must keep the item visible. */
import { fillAll, filler } from "./prepare";

/** Bands follow SEBI's own limits in facts.ts. A firm exactly at the automated
    system's limit needs the system, one exactly at the self-certification limit
    still self-certifies, and one exactly at the mid-size limit is mid-size. */
export type AumBand = "below-system-limit" | "self-certification" | "small-size" | "mid-size";

/** The kinds of AIF. An Angel Fund is now a kind of Category I with its own rules. */
export type AifKind = "aif-1" | "aif-2" | "aif-3" | "aif-angel";

export type FirmAnswer = "yes" | "no" | AumBand | AifKind | "not-sure";

export type FirmQuestionId =
  | "advisory-only"
  | "co-investment-only"
  | "uses-distributors"
  | "old-investments"
  | "related-parties"
  | "corporate-bonds"
  | "aum-band"
  | "advertises"
  | "eligible-fund-manager"
  | "wants-prim"
  | "client-name-only"
  | "runs-pms"
  | "runs-aif";

export interface FirmQuestion {
  id: FirmQuestionId;
  question: string;
  help: string;
  options: readonly { value: FirmAnswer; label: string }[];
}

const YES_NO: FirmQuestion["options"] = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
  { value: "not-sure", label: "Not sure" },
];

const AUM_BANDS: FirmQuestion["options"] = [
  { value: "below-system-limit", label: "Below {automation-from:number}" },
  { value: "self-certification", label: "{automation-from:number} to {self-certify-up-to:number}" },
  { value: "small-size", label: "Above {self-certify-up-to:number}, below {mid-size-from:number}" },
  { value: "mid-size", label: "{mid-size-from:number} and above" },
  { value: "not-sure", label: "Not sure" },
];

const AIF_KINDS: FirmQuestion["options"] = [
  { value: "no", label: "No" },
  { value: "aif-1", label: "Category I" },
  { value: "aif-2", label: "Category II" },
  { value: "aif-3", label: "Category III" },
  { value: "aif-angel", label: "Angel Fund" },
  { value: "not-sure", label: "Yes, more than one kind or not sure which" },
];

export const RAW_FIRM_QUESTIONS: readonly FirmQuestion[] = [
  { id: "runs-pms", question: "Do you run a PMS?", help: "That is, your firm is registered with SEBI as a portfolio manager. It counts as Yes until you choose. No leaves only the duties that bind an AIF.", options: YES_NO },
  { id: "advisory-only", question: "Do you only give advice, and never manage client money or securities yourselves?", help: "Say no if you offer any discretionary or non-discretionary service.", options: YES_NO },
  { id: "co-investment-only", question: "Are you only a co-investment portfolio manager?", help: "That means you only manage co-investments alongside an AIF that you also manage.", options: YES_NO },
  { id: "uses-distributors", question: "Does anyone outside the firm distribute your services?", help: "Include anyone paid a fee or commission for bringing in clients.", options: YES_NO },
  { id: "old-investments", question: "Do any clients still hold investments made through you before {regs-2020-start}?", help: "That is the date the 2020 Regulations were notified and came into force.", options: YES_NO },
  { id: "related-parties", question: "Do you invest, or want to be able to invest, client money in securities of your own related parties or associates?", help: "Mutual fund units are outside the current percentage limits.", options: YES_NO },
  { id: "corporate-bonds", question: "Do you buy or sell corporate bonds for clients in the secondary market?", help: "Primary issues do not count here.", options: YES_NO },
  { id: "aum-band", question: "How much do you manage, in Rs crore?", help: "This sets your cyber category. For that, SEBI uses the previous financial year's figure. Exactly {automation-from:number} or {self-certify-up-to:number} belongs in the second band.", options: AUM_BANDS },
  { id: "advertises", question: "Do you publish advertisements in any form?", help: "If you are unsure whether something counts as an advertisement, choose Not sure.", options: YES_NO },
  { id: "eligible-fund-manager", question: "Do you act as an eligible fund manager for offshore funds?", help: "This is the special status under the Income-tax Act.", options: YES_NO },
  { id: "wants-prim", question: "Do you want to offer the new mutual-fund-only service (PRIM)?", help: "PRIM is new in the 2026 Regulations.", options: YES_NO },
  { id: "client-name-only", question: "Are all client money and securities held in the client's own name with a bank or custodian, and is portfolio management your only such business?", help: "The tax rules leave some of these firms out of the yearly FATCA and CRS report (rule 238(5)(f)).", options: YES_NO },
  { id: "runs-aif", question: "Do you run an AIF?", help: "An alternative investment fund that is registered with SEBI and managed by your firm. It counts as No until you choose. Any other answer adds the AIF duties to this page.", options: AIF_KINDS },
];

export const FIRM_QUESTIONS = fillAll(RAW_FIRM_QUESTIONS, filler([]));
