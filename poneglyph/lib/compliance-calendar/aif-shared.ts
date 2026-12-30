/* Compliance Calendar: PMS duties that also bind an AIF. Each is written once, in
   its own file, and shown once. This list says why it binds an AIF too. */
import { mc, regs } from "./aif-common";
import { from } from "./fact-kinds";
import type { AlsoFor, RawItem } from "./types";

type Why = Omit<AlsoFor, "question">;
const named = (what: string, source: Why["source"]): Why => ({ text: `Also binds your AIF: ${what}`, source });

const BY_17_6_3 = mc("17.6.3", "All circulars/guidelines as may be issued by SEBI with respect to KYC requirements, Anti-Money Laundering and Outsourcing of activities shall be applicable to AIFs");
const MONEY = named("SEBI applies its KYC and money-laundering rules to AIFs. For the AIF, read 'client' as 'investor'.", BY_17_6_3);
const CYBER = named("the cyber framework is addressed to AIFs. The manager has one category for all of them.", from("CYBER-2024", "Addressees", "All Alternative Investment Funds (AIFs)"));
const DISPUTES = named("investors can use the same online process against an AIF's manager.", from("ODR-2023", "Schedule A, 1", "AIFs – Fund managers"));
const ACCESS = named("AIFs are on SEBI's list of firms that report on it.", from("ACCESS-2025", "Part D, Table D row 1", "Alternative Investment Funds(AIFs)"));
const DEATH = named("the circular is addressed to AIFs.", from("DEATH-2023", "Addressees, 10", "Alternate Investment Funds (AIFs)"));
const PERSON = from("INTERMEDIARIES-REGS", "16A, Explanation 1(c)", "investment manager of an alternative investment fund or infrastructure investment trust registered with the Board");
const FIT = named("the AIF, its sponsor and its manager must be fit and proper by the same list.", regs("4(f)", "the applicant, Sponsor and Manager are fit and proper persons based on the criteria specified in Schedule II of the Securities and Exchange Board of India (Intermediaries) Regulations, 2008"));
const UNSURE: Why = { text: "May also bind your AIF. The rule names 'intermediaries', and no text we read says whether that includes AIFs. Until an officer decides, follow it for the AIF too.", source: null, openQuestion: 53 };
const TAX = named("under the tax rules, a fund that a manager runs is an institution of its own. It sends its own report, unless its trustee reports for it.", from("IT-RULES-2026", "238(3), Explanation (c)(B)", "the gross income of which is primarily attributable to investing, reinvesting, or trading in financial assets, if the entity is managed by another entity"));

const SHARED: readonly (readonly [Why, readonly string[]])[] = [
  [named("the time is the same. AIF Regulation 24A says it for AIFs.", regs("24A(1)", "shall redress investor grievances promptly but not later than twenty-one calendar days from the date of receipt of the grievance")), ["grievance"]],
  [named("SEBI's list of rules in this circular includes the AIF Regulations.", from("SCORES-2023", "List of regulations", "Securities and Exchange Board of India (Alternative Investment Funds) Regulations, 2012")), ["scores-ready", "scores-review"]],
  [DISPUTES, ["dispute-portal", "dispute-client-arbitration", "dispute-firm-arbitration", "award-pay", "award-challenge"]],
  [DEATH, ["death-certificate", "death-no-certificate", "death-transmission", "death-on-hold"]],
  [ACCESS, ["accessibility-annual", "accessibility-audit", "accessibility-everyday"]],
  [named("the circular is addressed to AIFs.", from("SOCIAL-2026", "Addressees", "All Alternative Investment Funds (AIFs)")), ["social-media-names"]],
  [named("the rule names the manager of an AIF.", PERSON), ["association-limits", "ai-use"]],
  [named("the circular is addressed to AIFs. The manager may confirm the status itself.", from("ACCREDITED-2026", "Addressees", "All Alternative Investment Funds (“AIFs”)")), ["accreditation"]],
  [FIT, ["fit-proper-event", "fit-proper-replace", "fit-proper-owner"]],
  [named("SEBI uses the same procedure against an AIF.", regs("31(1)", "shall be dealt with in the manner provided under the Securities and Exchange Board of India (Intermediaries) Regulations, 2008")), ["sebi-notice-reply"]],
  [named("SEBI sends this advice to all entities that it regulates.", from("WRITTEN-2024", "Addressees", "All registered intermediaries/ regulated entities")), ["sebi-written-answers"]],
  [named("SEBI sends this advice to all entities that it regulates.", from("GMP-2026", "Addressees", "All Registered Intermediaries Regulated Entities")), ["grey-market-premium"]],
  [named("the rule binds every person.", from("FRAUD-REGS", "3", "No person shall directly or indirectly")), ["fair-dealing"]],
  [named("the rule binds every person who handles such information.", from("INSIDER-REGS", "3(5)", "of every person required to handle unpublished price sensitive information shall ensure that a structured digital database")), ["insider-database"]],
  [named("SEBI applies its outsourcing rules to AIFs.", BY_17_6_3), ["outsourcing"]],
  [MONEY, [
    "kyc-upload-kra", "kyc-account-closed", "kyc-not-opened", "kyc-address-proof", "kyc-ckycr", "kyc-clean-up", "kyc-new-registry", "kyc-process-changes", "kyc-outside-india", "kyc-checks", "kyc-online", "kyc-ongoing", "kyc-yearly-documents", "kyc-records",
    "aml-monthly-reports", "aml-other-reports", "aml-suspicious-report", "aml-sanctions-match", "aml-unfreeze", "aml-officers", "aml-policy", "aml-client-checks", "aml-risk-assessment", "aml-monitoring", "aml-sanctions-check", "aml-records", "aml-authority-orders", "aml-training",
  ]],
  [CYBER, [
    "cyber-quarterly-report", "cyber-vapt-start", "cyber-vapt-report", "cyber-self-certificate", "cyber-audit", "cyber-audit-report", "cyber-fix-findings", "cyber-recheck", "cyber-incident", "cyber-ai-advisory", "cyber-monitoring", "cyber-yearly-review",
    "cyber-after-incident", "cyber-report-corrections", "cyber-asset-list", "cyber-access-review", "cyber-logins", "cyber-logs", "cyber-contact", "cyber-crisis-plan", "cyber-updates", "cyber-software-parts", "cyber-vendors", "cyber-testing", "cyber-client-app", "cyber-data-care", "cyber-auditor", "cyber-mid-size",
  ]],
  [named("the cyber framework, which is addressed to AIFs, includes the cloud framework.", from("CYBER-2024", "Annexure-J", "Annexure-J: Framework for Adoption of Cloud Services")), ["cloud-rules", "cloud-yearly-review", "cloud-provider-fails"]],
  [TAX, ["fatca-form-166", "fatca-correct-report", "fatca-self-certification", "fatca-systems"]],
  [named("the rule binds every firm that must handle such information in its business.", from("INSIDER-REGS", "9(2)", "of every other person who is required to handle unpublished price sensitive information in the course of business operations shall formulate a code of conduct")), ["insider-code", "insider-yearly", "insider-breach"]],
  [UNSURE, ["market-news", "price-data", "intermediaries-general"]],
];

export const SHARED_IDS: readonly string[] = SHARED.flatMap(([, ids]) => ids);
const byId = new Map(SHARED.flatMap(([why, ids]) => ids.map((id) => [id, { question: "runs-aif", ...why } satisfies AlsoFor])));

/** Adds the words to each duty that also binds an AIF. */
export const withAif = (items: readonly RawItem[]): RawItem[] => items.map((i) => (byId.has(i.id) ? { ...i, alsoFor: byId.get(i.id)! } : i));
