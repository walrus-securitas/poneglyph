/* Compliance Calendar: every legal date, limit and extra period, once, with its
   source and exact words. A duty's own period is on the duty itself, with its
   quote. Texts use {name} to show a value, so changing it here changes the page. */
import { APPROVED } from "@/lib/rule-watch/approved";
import { AIF_FACTS } from "./aif-facts";
import { crore, date, from, lakh, lasts, percent, rupees } from "./fact-kinds";
import type { Fact } from "./types";

const TYPED_FACTS = {
  /* ── one-off dates ── */
  "regs-2026-start": {
    value: date("2027-04-01"),
    title: "SEBI's 2026 Portfolio Managers Regulations start",
    source: from("REG-2026", "1(2)", "These regulations shall come into effect from April 1, 2027."),
  },
  "ad-code-start": {
    value: date("2027-04-08"),
    title: "The new advertisement code starts",
    source: from("AD-2026", "15", "The provisions of this circular shall come into force with effect from April 08, 2027."),
  },
  "kyc-nov25-start": {
    value: date("2026-12-24"),
    title: "New KYC rules: tell the KRA about closed and unopened accounts",
    source: from("KYC-NOV25-2026", "6", "The provisions of this circular shall come into force, thirty (30) days from the date of issue of this circular i.e. December 24, 2026, unless specified otherwise."),
  },
  "kyc-nov4-start": {
    value: date("2026-12-03"),
    title: "New KYC rules for clients living outside India",
    source: from("KYC-NOV4-2026", "7", "thirty (30) days from the date of issue of this circular i.e. from December 03, 2026"),
  },
  "fit-proper-start": {
    value: date("2026-04-16"),
    title: "New 'fit and proper' rules",
    source: from("INTERMEDIARIES-REGS", "Note 2(q)", "April 16, 2026, by the Securities and Exchange Board of India (Intermediaries)"),
  },
  "social-media-start": {
    value: date("2026-05-01"),
    title: "Show your SEBI name and number on social media",
    source: from("SOCIAL-2026", "4 (start date)", "The provisions of this circular shall come into effect from May 1, 2026 for all contents"),
  },
  "upi-start": {
    value: date("2025-10-01"),
    source: from("UPI-2025", "8", "for investors for making payments to intermediaries w.e.f. October 01, 2025"),
  },
  "accessibility-fixes-due": {
    value: date("2027-01-31"),
    source: from("ACCESS-2026", "3", "Remediation of findings from the Audit” by January 31, 2027 in order to ensure compliance"),
  },
  "accessibility-fixes-first-due": {
    value: date("2026-07-31"),
    source: from("ACCESS-2025", "Annexure A, Table A row 4", "Remediation of findings from the audit and ensuring compliance with this circular. (Table-C4) July 31, 2026", true),
  },
  "accessibility-yearly-start": {
    value: date("2027-04-30"),
    source: from("ACCESS-2025", "Annexure A, note under Table A", "Annual compliance is to be submitted within 30 days of each Financial Year, effective April 30, 2027"),
  },
  "regs-2020-start": {
    value: date("2020-01-16"),
    source: from("REG-2020", "Footnote 1", "were published in the Gazette of India on January 16, 2020"),
  },
  "limits-2022-start": {
    value: date("2022-09-20"),
    source: from("REG-2020", "Footnote 46", "(Portfolio Managers) (Amendment) Regulations, 2022 w.e.f. 20-09.2022"),
  },
  "tax-rules-start": {
    value: date("2026-04-01"),
    source: from("FATCA-NOV-2026", "2", "with effect from April 1, 2026"),
  },
  "grievance-rule-start": {
    value: date("2023-08-18"),
    source: from("REG-2020", "Footnote to 34A", "(Facilitation of Grievance Redressal Mechanism) (Amendment) Regulations, 2023 w.e.f. 18-08-2023"),
  },
  "weapons-order-first": {
    value: date("2023-01-30"),
    source: from("AML-MC-2024", "56", "has issued an order dated January 30, 2023"),
  },
  "informal-guidance-fee": { value: rupees(50_000), source: from("INFORMAL-2025", "8(c)", "it shall be accompanied with a fee of ₹50,000/-") },
  "informal-guidance-answer": { value: lasts(60, "days"), source: from("INFORMAL-2025", "9", "not later than 60 days after the receipt of the application") },
  "registry-parallel": { value: lasts(30, "days"), source: from("CKYCRR-RUN-2026", "2", "will operate in parallel for a period of 30 days from the go-live of the CKYCRR2.0") },
  "registry-move-by": {
    value: date("2026-12-20"),
    source: from("CAMS-CKYCRR-2026", "Last part", "all concerned SRIs are requested to complete the aforesaid activities on or before December 20, 2026"),
  },

  /* ── the year ── */
  "financial-year-end": {
    value: { kind: "day", month: 3, day: 31 },
    source: from("MC-2025", "5.2.1.1", "as on March 31, every year based on audited account within 6 months from the end of Financial Year"),
  },

  /* ── money and shares ── */
  "minimum-net-worth": { value: crore(5), source: from("REG-2026", "4(a)(iv)(a)", "requirement of at least five crore rupees") },
  "liquid-share": { value: percent(10), source: from("REG-2026", "4(a)(iv)(c)", "at least ten percent of minimum net worth requirement in liquid assets") },
  "liquid-amount": {
    value: { kind: "share", percent: "liquid-share", of: "minimum-net-worth" },
    source: from("REG-2026", "4(a)(iv)(c)", "at least ten percent of minimum net worth requirement in liquid assets"),
  },
  "minimum-investment": { value: lakh(50), source: from("REG-2026", "16(3)", "worth less than fifty lakh rupees per client") },
  "minimum-investment-2020": { value: lakh(50), source: from("REG-2020", "23(2)", "shall not accept from the client, funds or securities worth less than fifty lakh rupees") },
  "minimum-after-payout": { value: lakh(50), source: from("PMS-FAQ-2024", "Question 15", "while ensuring that requisite minimum investment of INR 50 Lacs is maintained") },
  "prim-minimum": { value: lakh(25), source: from("REG-2026", "33(1)", "less than twenty–five lakh rupees from a client") },
  "renewal-fee": { value: lakh(5), source: from("REG-2026", "First Schedule, row 3", "Renewal fees (every three year) Rupees five lakh") },
  "automation-from": { value: crore(1000), source: from("MC-2025", "2.7.3.1", "with assets under management of INR 1000 crores or more under discretionary and non-discretionary services") },
  "self-certify-up-to": { value: crore(3000), source: from("CYBER-AUG-2025", "7.1, Table 1", "Rs. 3000 Crores and below", true) },
  "mid-size-from": { value: crore(10000), source: from("CYBER-AUG-2025", "7.1, Table 1", "Rs. 10,000 crores and above", true) },
  "cash-report-above": { value: lakh(10), source: from("PML-RULES", "3(1)(A)", "all cash transactions of the value of more than ten lakhs rupees or its equivalent in foreign currency") },
  "cross-border-above": { value: lakh(5), source: from("PML-RULES", "3(1)(E)", "all cross border wire transfers of the value of more than five lakh rupees") },
  "bond-share": { value: percent(10), source: from("MC-2025", "3.1.2", "at least 10% (by value) of their secondary market trades in CBs") },
  "unlisted-share-2020": { value: percent(25), source: from("REG-2020", "24(4)", "up to 25% of the assets under management of such clients in unlisted securities") },
  "market-soc-clients": { value: { kind: "count", count: 100, of: "clients" }, source: from("CYBER-APR-2025", "2.6", "have less than 100 clients shall be exempted from the requirement of mandatory Market-SOC") },

  /* ── periods used by more than one duty, or beside a duty's own ── */
  "material-change-2026": { value: lasts(15, "calendar days"), source: from("REG-2026", "15(2)(f)", "with the Board within fifteen calendar days of the material change") },
  "material-change-2025": { value: lasts(7, "working days"), source: from("DD-2025", "2.3", "filed with the Board within 7 working days from the date of change") },
  "bond-months-before": { value: lasts(2, "months"), source: from("MC-2025", "3.1.2", "in current month and immediate preceding two months") },
  "client-report-gap": { value: lasts(3, "months"), source: from("REG-2026", "24(1)", "but not exceeding a period of three months") },
  "audit-fix": { value: lasts(2, "months"), source: from("REG-2026", "25", "report within two months from the date of the auditor’s report") },
  "fee-block": { value: lasts(3, "years"), source: from("REG-2026", "7(1)", "expiry of the block of three years for which fees has been paid") },
  "fee-window": { value: lasts(3, "months"), source: from("REG-2026", "7(1)", "within three months prior to expiry of the block") },
  "start-business": { value: lasts(3, "years"), source: from("REG-2026", "6(7)", "shall commence its business activities within three years from the date of registration") },
  "charter-grievance": { value: lasts(30, "days"), source: from("MC-2025", "Annexure 4B, row 30", "Within 30 days, subject to all the information") },
  "principal-officer-experience": { value: lasts(5, "years"), source: from("REG-2020", "7(2)(d)(ii)", "experience of at least five years in related activities in the securities market") },
  "portfolio-experience": { value: lasts(2, "years"), source: from("REG-2020", "7(2)(d), first proviso", "at least 2 years of relevant experience is in portfolio management") },
  "accounts-shown": { value: lasts(3, "years"), source: from("REG-2026", "15(2)(c)(viii)", "for the immediately preceding three years") },
  "incident-portal": { value: lasts(24, "hours"), source: from("CYBER-2024", "RS.CO guideline 1", "shall be reported on SEBI Incident Reporting Portal within 24 hours") },
  "incident-other": { value: lasts(24, "hours"), source: from("CYBER-2024", "RS.CO guideline 1", "shall be reported to SEBI, CERT-In and NCIIPC (as applicable) within 24 hours") },
  "incident-fixes": { value: lasts(7, "days"), source: from("CYBER-2024", "Annexure O, part B, 3.3, Table 36", "2 Mitigation measure 7 Days", true) },
  "incident-cause": { value: lasts(30, "days"), source: from("CYBER-2024", "Annexure O, part B, 3.3, Table 36", "3 Root Cause Analysis (RCA) report** 30 Days", true) },
  "incident-vapt": { value: lasts(45, "days"), source: from("CYBER-2024", "Annexure O, part B, 3.3, Table 36", "5 Vulnerability Assessment and Penetration 45 days", true) },
  "incident-forensic": { value: lasts(75, "days"), source: from("CYBER-2024", "Annexure O, part B, 4.3", "shall be 75 days from date of reporting of incident.") },
  "logs-kept": { value: lasts(2, "years"), source: from("CYBER-2024", "PR.AA guideline 1(e)", "stored in a secure location for a time period not less than two (2) years", true) },
  "logs-online": { value: lasts(6, "months"), source: from("CYBER-2024", "PR.AA guideline 1(e)", "(atleast 6 months in online mode and rest in archival mode)", true) },
  "logs-india": { value: lasts(180, "days"), source: from("CERTIN-2022", "(iv)", "maintain them securely for a rolling period of 180 days") },
  "restart-within": { value: lasts(2, "hours"), source: from("CYBER-AUG-2025", "6.10", "to enable the safe resumption of critical operations within two hours of a disruption") },
  "data-loss": { value: { kind: "count", count: 15, of: "minutes" }, source: from("CYBER-AUG-2025", "6.10", "Further, RPO for critical systems shall be 15 minutes") },
  "stop-gap": { value: lasts(6, "months"), source: from("CYBER-2024", "PR.MA guideline 6", "shall be implemented for legacy systems for a maximum period of 6 months") },
  "patch-high": { value: { kind: "count", count: 1, of: "week" }, source: from("CYBER-2024", "PR.MA guideline 11, table", "Upper/ maximum Timeline 1 High 1 week", true) },
  "patch-moderate": { value: { kind: "count", count: 2, of: "weeks" }, source: from("CYBER-2024", "PR.MA guideline 11, table", "2 Moderate 2 weeks", true) },
  "patch-low": { value: lasts(1, "months"), source: from("CYBER-2024", "PR.MA guideline 11, table", "3 Low 1 month", true) },
  "same-auditor": { value: lasts(3, "years"), source: from("CYBER-2024", "PR.IP.S14, guideline (b)", "can audit the RE for a maximum period of three consecutive years", true) },
  "auditor-gap": { value: lasts(2, "years"), source: from("CYBER-2024", "PR.IP.S14, guideline (b)", "only after a cooling off period of two years", true) },
  "auditor-advice": { value: lasts(2, "years"), source: from("CYBER-2024", "Annexure D, 1(e)", "shall not have been engaged over the last two years in any consulting engagement", true) },
  "registry-update": { value: lasts(7, "days"), source: from("PML-RULES", "9(1-D)", "within seven days or within such period as may be notified by the Central Government") },
  "client-update": { value: lasts(30, "days"), source: from("PML-RULES", "9(9B)", "within 30 days of such updation") },
  "record-years": { value: lasts(5, "years"), source: from("AML-MC-2024", "50", "for a period of five years from the date of transactions between the client and intermediary") },
  "aml-appeal": { value: lasts(45, "days"), source: from("PMLA", "Section 26(3)", "shall be filed within a period of forty-five days from the date on which a copy of the order made by the") },
  "tax-defect": { value: lasts(30, "days"), source: from("IT-ACT-2025", "508(5)", "to rectify the defect within thirty days from the date of such") },
  "tax-notice": { value: lasts(30, "days"), source: from("IT-ACT-2025", "508(7)", "within a period not exceeding thirty days from the date of service of such notice") },
  "kra-procedure-wait": { value: lasts(30, "days"), source: from("KYC-NOV25-2026", "7", "KRAs shall, within thirty (30) days from the date of issue of this circular, issue a Standard Operating Procedure (SOP)") },
  "kyc-nov25-wait": { value: lasts(30, "days"), source: from("KYC-NOV25-2026", "6", "thirty (30) days from the date of issue of this circular i.e. December 24, 2026") },
  "death-check-records": { value: lasts(7, "years"), source: from("DEATH-2023", "footnote 8", "Record of such interaction shall be duly preserved by the intermediary for a period of seven years.") },
  "fit-proper-holding": { value: percent(20), source: from("INTERMEDIARIES-REGS", "Schedule II, 2(c), proviso", "any person holding twenty percent or more voting rights") },
  "accreditation-valid": { value: lasts(3, "years"), source: from("ACCREDITED-2026", "4.1", "Accreditation determined by a Manager shall be valid for a period of three years from the date of accreditation.") },
  "accreditation-records": { value: lasts(5, "years"), source: from("ACCREDITED-2026", "6.2", "for atleast five years from the date of accreditation or until five years after the investor ceases to be an investor") },
  "general-certificate-day": { value: { kind: "day", month: 4, day: 1 }, source: from("INTERMEDIARIES-REGS", "12(1)", "on the 1 April of each year certifying") },
  "general-change-days": { value: lasts(15, "days"), source: from("INTERMEDIARIES-REGS", "4(2)", "shall be updated by the intermediary promptly but not later than fifteen days of the occurrence of such change") },
  "dispute-notice": { value: lasts(15, "calendar days"), source: from("ODR-2023", "12", "after having given due notice of at least 15 calendar days to the investor/client for resolution of the dispute") },
  "arbitration-deposit": { value: percent(100), source: from("ODR-2023", "20(b) and (c)", "the Market Participant shall make the deposit of 100% of the admissible claim value with the relevant MII") },
  "arbitration-deposit-days": { value: lasts(5, "days"), source: from("ODR-2023", "20(c)", "within further 5 days of this intimation, shall deposit 100% of the admissible claim value") },
  "crisis-plan-other": { value: lasts(2, "years"), source: from("CYBER-2024", "RS.IM, footnote 32", "Once in two years for Mid-size and small-size REs.") },
  "notice-extension": { value: lasts(15, "calendar days"), source: from("INTERMEDIARIES-REGS", "30A(3), proviso", "permit the noticee to submit a written response within a further period not exceeding fifteen calendar days") },
  "award-stay": { value: lasts(3, "months"), source: from("ODR-2023", "24", "if a stay is not granted within 3 months from the date of the receipt of award, complete adherence to the terms of the arbitral award must be done") },
  "preclear-window": { value: { kind: "count", count: 7, of: "trading days" }, source: from("INSIDER-REGS", "Schedule C, 7", "shall not be more than seven trading days, within which trades that have been pre-cleared have to be executed by the designated person") },
  "contra-trade": { value: lasts(6, "months"), source: from("INSIDER-REGS", "Schedule C, 8", "shall not be less than six months, within which a designated person who is a connected person of the listed company") },
  "insider-leaver-contact": { value: lasts(1, "years"), source: from("INSIDER-FAQ-2026", "48", "make efforts to maintain updated address and contact details of such persons for one year after resignation from service") },
  "insider-leaver-records": { value: lasts(5, "years"), source: from("INSIDER-FAQ-2026", "48", "Such data should be preserved by the company/ intermediary/ fiduciary for a period of 5 years") },
  "insider-records": { value: lasts(8, "years"), source: from("INSIDER-REGS", "3(6)", "is preserved for a period of not less than eight years after completion of the relevant transactions") },
  "nism-valid": { value: lasts(3, "years"), source: from("CERT-REGS", "5(1)", "The certificate granted under regulation 3 shall be valid for a period of three years") },
  "lapse-reminders": { value: { kind: "count", count: 3, of: "reminders" }, source: from("DIST-LAPSE-2023", "4.2(d)", "A minimum of three (3) notices/reminders should be given by the Portfolio Manager to the distributor") },
  "distributor-cooling": { value: lasts(30, "days"), source: from("DIST-CHANGE-2025", "1", "after a cooling off period of 30 days from the date of change of distributor code in the client database") },
  "payout-corporate-action": { value: lasts(15, "days"), source: from("PAYOUT-2023", "6", "15 days from settlement of the last corporate action (for client's securities/investments), whichever is later") },
  "price-data-lag": { value: lasts(30, "days"), source: from("PRICE-DATA-2026", "6.1", "to the participants, with a lag of thirty days") },
  "gst-on-fees": { value: percent(18), source: from("GST-2022", "1", "be subject to GST at the rate of 18%") },
  "control-exit": { value: lasts(30, "calendar days"), source: from("MC-2025", "1.5.1.4", "within a period of not less than 30 calendar days, from the date of such communication") },
  "account-opening-other": { value: lasts(14, "working days"), source: from("MC-2025", "Annexure 4B, table rows 2 and 3", "Opening of PMS account 14 days from receipt of all requisite documents") },
  "books-years": { value: lasts(5, "years"), source: from("REG-2026", "22", "for a minimum period of five years") },
  "performance-years": { value: lasts(3, "years"), source: from("MC-2025", "4.5.1", "grouped by investment category for the past three years") },
  "operating-cost-cap": { value: percent(0.5), source: from("MC-2025", "6.1.3.3", "shall not exceed 0.50% per annum of the client’s average daily AUM") },
  "associate-charges-cap": { value: percent(20), source: from("MC-2025", "6.1.3.4", "shall be capped at 20% by value per associate (including self) per service") },
  "exit-load-first": { value: percent(3), source: from("MC-2025", "6.1.4.1.1", "In the first year of investment, maximum of 3% of the amount redeemed.") },
  "exit-load-second": { value: percent(2), source: from("MC-2025", "6.1.4.1.2", "In the second year of investment, maximum of 2% of the amount redeemed.") },
  "exit-load-third": { value: percent(1), source: from("MC-2025", "6.1.4.1.3", "In the third year of investment, maximum of 1% of the amount redeemed.") },
  "exit-load-ends": { value: lasts(3, "years"), source: from("MC-2025", "6.1.4.1.4", "After a period of three years from the date of investment, no exit") },
  "related-one": { value: percent(15), source: from("MC-2025", "3.4.2 and Annexure 3A, 2", "Equity 15% 25% Debt and hybrid 15% 25% securities") },
  "related-several": { value: percent(25), source: from("MC-2025", "3.4.2 and Annexure 3A, 2", "Equity 15% 25% Debt and hybrid 15% 25% securities") },
  "related-all": { value: percent(30), source: from("MC-2025", "3.4.2", "shall invest up to a maximum of 30 percent of their client’s portfolio") },
  "fund-group-share": { value: percent(25), source: from("MF-MC-2026", "13.1, item 6(c), and the investment compliance test, row 9", "Listed securities of group companies of the sponsor which is in excess of 25 per cent of the net assets") },
  "consent-letter-size": { value: { kind: "count", count: 12, of: "point" }, source: from("MC-2025", "3.5.3", "shall be prominently highlighted and not be below size 12 font") },
  "pan-trade-above": { value: lakh(1), source: from("IT-RULES-2026", "159(1), Table, row 5", "Amount exceeding ₹ 100000 per transaction", true) },
  "company-return-day": { value: { kind: "day", month: 10, day: 31 }, source: from("IT-ACT-2025", "263(1)(c), Table, row 2", "Company (in cases other than those 31st October. mentioned in Sl. No. 1).") },
  "report-before-return": { value: lasts(1, "months"), source: from("IT-ACT-2025", "173(d)", "means the date one month before the due date for", true) },
  "camera-years": { value: lasts(3, "years"), source: from("APMI-INFRA", "g", "the recordings should be preserved for a period not less than 3 financial years") },
  "dealing-log-years": { value: lasts(8, "years"), source: from("APMI-INFRA", "j", "should be preserved for not less than a period of 8 years") },
  "benchmark-exit": { value: lasts(30, "days"), source: from("APMI-BENCH-SOP", "C", "for a period of 30 days to exit without load") },
  "unrated-share": { value: percent(10), source: from("MC-2025", "3.6.3", "may invest up to 10% of the assets under management of such clients in unlisted unrated securities") },
} as const satisfies Record<string, Fact>;

/** With the dates and numbers approved on the New Rules page. */
export const FACTS = { ...TYPED_FACTS, ...AIF_FACTS, ...APPROVED.facts } as typeof TYPED_FACTS & typeof AIF_FACTS;

export type FactId = keyof typeof FACTS;
