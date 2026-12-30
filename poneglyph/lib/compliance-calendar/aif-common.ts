/* Compliance Calendar: what the AIF duty files share. An AIF duty is on the page
   only when the firm says that it runs an AIF. */
import { NOTHING_TO_FILE, SI_PORTAL } from "./filing-places";
import type { AifKind } from "./firm-questions";
import type { AppliesTo, Filing, RawItem } from "./types";

const QUESTION = "runs-aif";
const only = (who: string, ...appliesWhen: AifKind[]): AppliesTo => ({ who, decidedBy: { question: QUESTION, appliesWhen } });

export const EVERY_AIF: AppliesTo = { who: "Every AIF", decidedBy: { question: QUESTION, appliesWhen: ["aif-1", "aif-2", "aif-3", "aif-angel"], sure: true } };
export const NOT_ANGEL = only("AIFs in Category I, II and III, but not Angel Funds", "aif-1", "aif-2", "aif-3");
export const CAT_1_2 = only("AIFs in Category I and II, but not Angel Funds", "aif-1", "aif-2");
export const CAT_1_2_ANGEL = only("AIFs in Category I and II, and Angel Funds", "aif-1", "aif-2", "aif-angel");
export const CAT_1 = only("AIFs in Category I, but not Angel Funds", "aif-1");
export const CAT_2 = only("AIFs in Category II", "aif-2");
export const CAT_2_3 = only("AIFs in Category II and III", "aif-2", "aif-3");
export const CAT_3 = only("AIFs in Category III", "aif-3");
export const ANGEL = only("Angel Funds", "aif-angel");

/** The same group of firms, in narrower words. */
export const but = (group: AppliesTo, who: string): AppliesTo => ({ ...group, who });

/** SEBI's Master Circular for AIFs, and its AIF Regulations. */
export const mc = (paragraph: string, quote: string) => ({ doc: "AIF-MC-2026", paragraph, quote }) as const;
export const regs = (paragraph: string, quote: string) => ({ doc: "AIF-REGS", paragraph, quote }) as const;

/** What most AIF duties have in common. */
export const AIF = {
  type: "Regular filing",
  startsOn: null,
  label: "Required by SEBI",
  status: "Checked against official text",
  filing: NOTHING_TO_FILE,
} as const satisfies Partial<RawItem>;

export const always = (note = "Applies all the time.") => ({ kind: "ongoing", note }) as const;

export const onSiPortal = (paragraph: string, text = "On the SEBI Intermediary Portal."): readonly Filing[] => [
  { kind: "named", text, link: SI_PORTAL, source: { doc: "AIF-MC-2026", paragraph } },
];
const ELSE_ON_PAPER = "If the portal has no form for it, send it on paper (SEBI's answers of {issued AIF-FAQ-2025}, 2).";
/** 1.1.1: compliance reports and applications go only through the portal. */
export const applyOnPortal = onSiPortal("1.1.1", `On the SEBI Intermediary Portal. SEBI takes applications and compliance reports from AIFs only there. ${ELSE_ON_PAPER}`);
/** A letter to SEBI that is neither clearly an application nor a compliance report. */
export const letterToSebi: readonly Filing[] = [
  { kind: "not-confirmed", note: `It goes to SEBI, but the rule does not say how. AIFs send compliance reports and applications only on the SEBI Intermediary Portal (Master Circular 1.1.1), so try the portal first. ${ELSE_ON_PAPER}` },
];
export const REPORTING_EMAIL = { label: "aifreporting@sebi.gov.in", href: "mailto:aifreporting@sebi.gov.in" };
export const byAifEmail = (paragraph: string, text: string): readonly Filing[] => [
  { kind: "named", text, link: REPORTING_EMAIL, source: { doc: "AIF-MC-2026", paragraph } },
];
export const toInvestors = (text = "It goes to your investors, not to SEBI."): readonly Filing[] => [{ kind: "none", text }];
export const toCustodian = (text = "It goes to your custodian. Ask it for the format."): readonly Filing[] => [{ kind: "none", text }];

export const CO = "Compliance officer";
export const HEAD = "CEO, director or partner of the manager";
export const FM = "Fund manager";
export const OPS = "Fund operations";
export const FINANCE = "Finance";
export const SERVICE = "Investor service team";
export const LEGAL = "Legal";
export const TRUSTEE = "Trustee, or the board or partners of the AIF";
