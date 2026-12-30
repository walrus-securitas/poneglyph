/* Compliance Calendar: filing places that more than one duty uses. A place is
   given only when a source names it. A link is given only when a source prints
   the address. */
import type { Filing } from "./types";

export const ON_ODR: readonly Filing[] = [
  { kind: "named", text: "On the Smart ODR portal.", link: { label: "smartodr.in", href: "https://smartodr.in/login" }, source: { doc: "ODR-2023", paragraph: "5, footnote" } },
];
export const SI_PORTAL = { label: "siportal.sebi.gov.in", href: "https://siportal.sebi.gov.in" };
export const NOTHING_TO_FILE: readonly Filing[] = [{ kind: "none", text: "Nothing to file. Keep the evidence." }];

export const yearlyUpload = (name: string): readonly Filing[] => [
  {
    kind: "named",
    text: `Upload it on the SEBI Intermediary Portal as "${name}". Keep the signed paper copy.`,
    link: { label: "siportal.sebi.gov.in/intermediary", href: "https://siportal.sebi.gov.in/intermediary" },
    source: { doc: "MC-2025", paragraph: "SEBI letter 5, para 5.1 and upload manual" },
  },
];
export const ACCESS_EMAIL: readonly Filing[] = [
  {
    kind: "named",
    text: "Email SEBI in the set format.",
    link: { label: "digital_acc@sebi.gov.in", href: "mailto:digital_acc@sebi.gov.in" },
    source: { doc: "ACCESS-2025", paragraph: "Annexure A, Part B" },
  },
];
export const ON_KRA_SYSTEM: readonly Filing[] = [
  {
    kind: "named",
    text: "On your KRA's system, as a KYC modification request. In 'Any other information' write 'Demise Reporting with Verification', 'Demise Pending Verification' or 'Intimation of death of investor is false'.",
    source: { doc: "DEATH-SOP-2026", paragraph: "Part A, G(12) and I(4) to (5)" },
  },
];
/* A KRA's own page says how to file. It never creates a duty. */
export const KRA_PROCEDURE: Filing = {
  kind: "expected",
  text: "SEBI told the KRAs to publish a procedure within {kra-procedure-wait} of {issued KYC-NOV25-2026}. That time is over. Ask your KRA for it, and until you have it, ask how.",
  lastChecked: "{kra sites checked}",
};
export const CAMS_DELINK: readonly Filing[] = [
  {
    kind: "named",
    text: "If your KRA is CAMS KRA: log in, open KYC, then Transactions, then KYC Delink. Enter the PAN and date of birth, and give the reason. CAMS wrote this on {issued CAMS-DELINK-2025}, before the new circular.",
    link: { label: "www.camskra.com", href: "https://www.camskra.com" },
    source: { doc: "CAMS-DELINK-2025", paragraph: "One by One through screen-based login" },
  },
  KRA_PROCEDURE,
];
export const TAX_PORTAL: readonly Filing[] = [
  { kind: "not-confirmed", note: "It goes to the Income Tax Department online, signed with a digital signature. The older Form 61B went through report.insight.gov.in. That page did not mention Form 166 when we opened it on {last checked}." },
];
export const FINGATE: readonly Filing[] = [
  {
    kind: "named",
    text: "FIU-IND's FINGate 2.0 portal: log in, then My Reports. Only the Principal Officer can submit.",
    link: { label: "fingate.gov.in", href: "https://fingate.gov.in" },
    source: { doc: "FIU-MANUAL", paragraph: "Reports module, version 1.4" },
  },
];
export const FIU_EMAIL = { label: "dir@fiuindia.gov.in", href: "mailto:dir@fiuindia.gov.in" };
/* The guides say how to fill in and send the files. The duty is SEBI's. */
export const OFFSITE_FILES: readonly Filing[] = [
  {
    kind: "named",
    text: "Upload the files on SEBI's SI Portal with your own login. For each month, send the PM master first, then the pool account, client master and client folio master files, then the rest. If a report has nothing in it, tick 'Nil Report'. An empty file is rejected.",
    link: SI_PORTAL,
    source: { doc: "ODS-XML-6", paragraph: "1.1, 1.6 and Important Note" },
  },
  {
    kind: "named",
    text: "One error in a client report sends back all client reports for that month. Leave listed shares out of the client holding report. Show bank deposits there as 'Other' and 'Cash', not as debt.",
    source: { doc: "ODS-HELP-2024", paragraph: "3, 4 and 8" },
  },
  {
    kind: "named",
    text: "If you only give advice, fill in five files: PM master, PM expenses, client master, client folio master and client expenses. For the rest, SEBI's newer guide (1.6) says to tick 'Nil Report'.",
    source: { doc: "ODS-CLARIFY", paragraph: "Question 4" },
  },
];
/* APMI passed on SEBI's list of addresses in December 2023. It says documents
   sent to a SEBI officer's own address do not count. */
export const DISCLOSURE_EMAIL: readonly Filing[] = [
  {
    kind: "named",
    text: "Email it to SEBI, in the material change format. This address is from SEBI's list of {issued SEBI-MAIL-2023}.",
    link: { label: "pmsdisclosure@sebi.gov.in", href: "mailto:pmsdisclosure@sebi.gov.in" },
    source: { doc: "SEBI-MAIL-2023", paragraph: "Table, row 1" },
  },
];
const APPLICATION = { label: "pmsapplication@sebi.gov.in", href: "mailto:pmsapplication@sebi.gov.in" };
export const APPLICATION_EMAIL: readonly Filing[] = [
  {
    kind: "named",
    text: "Letters about a PMS application go to this address, says SEBI's list of {issued SEBI-MAIL-2023}. No source says where the transfer application itself goes, so ask there first.",
    link: APPLICATION,
    source: { doc: "SEBI-MAIL-2023", paragraph: "Table, row 2(i)" },
  },
];
export const CO_INVESTMENT_REPORT: Filing = {
  kind: "named",
  text: "Co-investment: email that monthly report to SEBI. The portal did not take it when SEBI made its list of {issued SEBI-MAIL-2023}. Check first if it does now.",
  link: APPLICATION,
  source: { doc: "SEBI-MAIL-2023", paragraph: "Table, row 2(ii)" },
};
export const TO_SEBI: readonly Filing[] = [{ kind: "not-confirmed", note: "It goes to SEBI, but the source does not say how." }];
