/* Compliance Calendar: what the sources leave unclear. Items link to these by
   number. A number is never used again: a question that a source answers moves
   to the second list, with the words that answer it. Until an officer answers
   an open one, the item stays visible, and the page follows our choice: the
   earlier date or the stricter limit. */
import { ALL_ITEMS } from "./items";
import { fillAll, filler } from "./prepare";
import type { SourceRef } from "./types";

export interface OpenQuestion {
  number: number;
  question: string;
  /** what the page does until an officer answers: the earlier date or the stricter limit */
  choice: string;
  why: string;
  sources: readonly SourceRef[];
}

/** A question that an official source answers. The officer can still disagree. */
export interface AnsweredQuestion {
  number: number;
  question: string;
  answer: string;
  /** the open question that now covers it */
  partOf?: number;
  sources: readonly (SourceRef & { quote: string })[];
}

export const RAW_OPEN_QUESTIONS: readonly OpenQuestion[] = [
  {
    number: 1,
    question: "Whose holidays count for 'working days': SEBI's, the stock exchanges' or your office's? The PMS circulars do not say.",
    choice: "Count Monday to Friday, and show the later date where a stock exchange holiday would move it.",
    why: "Monday to Friday gives the earliest date. Two rules do say whose days they mean, the advertisement code and the 'fit and proper' rules: the stock exchanges'. There we leave those holidays out.",
    sources: [{ doc: "MC-2025", paragraph: "5.1.2 and 5.6.6" }, { doc: "REG-2020", paragraph: "22(7)" }, { doc: "KYC-NOV25-2026", paragraph: "3.1.2, 3.4.1.1 and 3.4.3.1" }],
  },
  {
    number: 3,
    question: "Has SEBI asked for the books audit certificate as a separate filing, or only as an upload on PARAS?",
    choice: "Have the certificate ready by the deadline, as if SEBI had asked for it.",
    why: "If SEBI asks and it is not ready, you are late.",
    sources: [{ doc: "REG-2020", paragraph: "30(2)" }, { doc: "REG-2026", paragraph: "23(4)" }],
  },
  {
    number: 4,
    question: "Does the {liquid-assets.period:adjective} transition cover only the {liquid-share} in liquid assets, or the whole net worth clause including the new definition? Which definition applies to the certificate as on {regs-2026-start:day before}?",
    choice: "Only the liquid part gets the extra time. The new definition applies from {regs-2026-start}. For the certificate before that, check that you have enough under both definitions.",
    why: "The extra time stands only in the clause on liquid assets, so this is the stricter reading.",
    sources: [{ doc: "REG-2026", paragraph: "2(1)(u) and 4(a)(iv)(d)" }],
  },
  {
    number: 5,
    question: "Does the first day of a period count? If it does, the periods that run from {regs-2026-start} end on {liquid-assets.first due} and {old-investment-limits.first due}, and the KYC clean-up ends on {kyc-clean-up.first due}. If not, each ends a day later.",
    choice: "Yes. Count the first day, and plan for the earlier date.",
    why: "SEBI counts that way in its KYC circular: {kyc-nov25-wait} from {issued KYC-NOV25-2026} end on {kyc-nov25-start}. If it counts the other way elsewhere, you are only a little early.",
    sources: [{ doc: "KYC-NOV25-2026", paragraph: "3.4.1, 3.4.3 and 6" }, { doc: "REG-2026", paragraph: "4(a)(iv)(d), 6(8), 16(5) and 17(1)(l)" }],
  },
  {
    number: 6,
    question: "From {regs-2026-start} the Regulations say {material-change-2026}, but two older circulars say {material-change-2025} for all changes and {related-party-disclosure-update.period} for related-party details. Which will you follow until SEBI updates them?",
    choice: "For each change, use the date that comes first.",
    why: "It meets both texts.",
    sources: [{ doc: "REG-2026", paragraph: "15(2)(f) and (i)" }, { doc: "DD-2025", paragraph: "2.3" }, { doc: "MC-2025", paragraph: "4.7.3" }],
  },
  {
    number: 7,
    question: "Must agreements signed before {regs-2026-start} be changed to match the Third Schedule, and if so by when?",
    choice: "Plan to update agreements with existing clients too, and start before {regs-2026-start}.",
    why: "It is the stricter reading. A change needs the client's consent, so it takes time.",
    sources: [{ doc: "REG-2026", paragraph: "15(1), 46(2) and Third Schedule" }],
  },
  {
    number: 8,
    question: "Is the first yearly Disclosure Document filing due by {disclosure-document-yearly.first due}, for the year ending the day before the Regulations start?",
    choice: "Yes. Plan for it.",
    why: "The Regulations are in force on that day and leave out no first year.",
    sources: [{ doc: "REG-2026", paragraph: "1(2) and 15(2)(d) to (g)" }],
  },
  {
    number: 10,
    question: "Which accessibility reports have you already sent to SEBI, and is the yearly report still due on {accessibility-annual.first due} after the extension to {accessibility-fixes-due}?",
    choice: "Treat both dates as real: the fixes on {accessibility-fixes-due}, and the yearly report on {accessibility-annual.first due}.",
    why: "The extension does not mention the yearly report.",
    sources: [{ doc: "ACCESS-2026", paragraph: "3 and 4" }, { doc: "ACCESS-2025", paragraph: "Annexure A, Table A" }],
  },
  {
    number: 11,
    question: "On what date does your current {fee-block:adjective} fee block end?",
    choice: "We cannot work this out. Look up the date on your last fee receipt now.",
    why: "Only your firm has this date, and SEBI may suspend a firm that does not pay in time.",
    sources: [{ doc: "REG-2026", paragraph: "7(1)" }],
  },
  {
    number: 12,
    question: "Is the {minimum-investment} for old investments measured by the amount first invested or by today's value?",
    choice: "Count a client as below the minimum if either figure is below it.",
    why: "It finds more clients, so none is missed.",
    sources: [{ doc: "REG-2026", paragraph: "16(5)" }, { doc: "MC-2025", paragraph: "2.5.1.1" }],
  },
  {
    number: 13,
    question: "What applies to investments made between {regs-2020-start} and the 2022 amendment? The old exemption ends, and the new {old-investment-limits.period} covers only those made before the 2020 Regulations.",
    choice: "Give these investments no extra time. Meet the limits from {regs-2026-start}.",
    why: "The extra time is written only for older investments.",
    sources: [{ doc: "REG-2020", paragraph: "24(3E), first proviso" }, { doc: "REG-2026", paragraph: "17(1)(l)" }],
  },
  {
    number: 14,
    question: "If you only give advice, do you now need the written policy? The Regulations have no exemption, but SEBI's 2023 letter does.",
    choice: "Yes. Have the policy in place by {regs-2026-start}.",
    why: "The Regulations name every portfolio manager and leave nobody out.",
    sources: [{ doc: "REG-2026", paragraph: "16(21)" }, { doc: "MC-2025", paragraph: "SEBI letter 4, para 4.1.3" }],
  },
  {
    number: 15,
    question: "Which asset figure sets your cyber category: {financial-year-end}, an average, or the highest? And does it include advisory assets? SEBI only says 'data of the previous financial year'.",
    choice: "Use the highest figure, with advisory assets in it.",
    why: "It can only put you in a stricter category.",
    sources: [{ doc: "CYBER-2024", paragraph: "Section 2 (thresholds)" }, { doc: "CYBER-AUG-2025", paragraph: "7.1" }],
  },
  {
    number: 16,
    question: "When, and through which channel, must the cyber self-certificate be sent?",
    choice: "Send it with the VAPT report, by the same date and in the same way.",
    why: "SEBI wants that report attached to the certificate, so they belong together.",
    sources: [{ doc: "CYBER-2024", paragraph: "4.4.6 and Annexure P" }],
  },
  {
    number: 17,
    question: "Do you send the quarterly cyber report even when nothing happened, and through which channel?",
    choice: "Yes. If nothing happened, send a report that says so.",
    why: "SEBI asks for it every quarter and makes no exception for a quiet one.",
    sources: [{ doc: "CYBER-2024", paragraph: "RS.CO guideline 4" }],
  },
  {
    number: 21,
    question: "Must your firm itself report forged notes and cross-border transfers above {cross-border-above} to FIU-IND? The government rule names every reporting entity. But SEBI's circular lists only the cash, non-profit and suspicious transaction reports, and FIU-IND's manual shows these two forms for banks, insurers and some others, not for brokerage firms.",
    choice: "Report them, if there were such transactions. If the portal does not offer your firm the form, write to FIU-IND.",
    why: "The government rule names every reporting entity, and no source says that you are left out.",
    sources: [{ doc: "PML-RULES", paragraph: "3(1)(C), 3(1)(E) and 8(1)" }, { doc: "AML-MC-2024", paragraph: "73 and 74" }, { doc: "FIU-MANUAL", paragraph: "list of reports, 1.5.1.1 to 1.5.1.34" }],
  },
  {
    number: 22,
    question: "Is your firm a Reporting Financial Institution under the tax rules? Rule 238(5)(f) leaves out a firm that counts as a financial institution only because it gives advice, manages portfolios or places trades for clients whose money and securities are held in the client's own name at another institution. Is that true for all your clients?",
    choice: "Treat the firm as one, and send a nil statement if there is nothing to report.",
    why: "If it turns out that you are one, nothing is late.",
    sources: [{ doc: "IT-RULES-2026", paragraph: "238(3), 238(5)(f) and 238(8)" }, { doc: "FATCA-NOV-2026", paragraph: "4 to 6" }],
  },
  {
    number: 23,
    question: "Has SEBI published a Gazette notice that starts Chapters II to IV of the Intermediaries Regulations for portfolio managers? Regulation 1(2) needs one for each class of firms. If it has, a compliance officer's certificate is due every {general-certificate-day}, and changed details must be updated within {general-change-days}.",
    choice: "Follow both now, as if SEBI had published the notice.",
    why: "It is the stricter reading, and little extra work. SEBI's advisory of {issued GMP-2026} also treats regulation 16, which stands in the same chapters, as binding on every intermediary.",
    sources: [{ doc: "INTERMEDIARIES-REGS", paragraph: "1(2), 4(2), 12(1) and 16" }, { doc: "GMP-2026", paragraph: "4(b)" }],
  },
  {
    number: 24,
    question: "When a client starts arbitration, do you pay your fees within {dispute-client-arbitration.period}, or within {dispute-client-arbitration.other} with the deposit? Two paragraphs of the same circular differ.",
    choice: "Pay both by the earlier date.",
    why: "It meets both paragraphs.",
    sources: [{ doc: "ODR-2023", paragraph: "20(b) and 28(c)" }],
  },
  {
    number: 25,
    question: "Does your firm treat APMI's 'best practices' as rules? They cover pay-out times when a client leaves, distributors whose certificate lapses, changing distributor, third-party money, and cameras and records in the dealing room. APMI says SEBI confirmed the first two, and that SEBI looks at the office list on its visits. We found no SEBI circular that sets them.",
    choice: "Follow them as if they were rules.",
    why: "It is the stricter reading. The page still labels them as APMI's, not SEBI's.",
    sources: [{ doc: "PAYOUT-2023", paragraph: "6" }, { doc: "DIST-LAPSE-2023", paragraph: "4" }, { doc: "DIST-CHANGE-2025", paragraph: "1 to 4" }, { doc: "THIRD-PARTY-2026", paragraph: "A to F" }, { doc: "APMI-INFRA", paragraph: "a to j" }],
  },
  {
    number: 26,
    question: "By when must the monitoring module and SEBI's alerts be answered on the PARAS portal? SEBI's letter gives {compliance-monitoring-module.other} for the module. APMI's newer manual for the portal says {compliance-monitoring-module.period} for both. Ask APMI which one the portal uses.",
    choice: "Plan for the earlier one.",
    why: "It meets both texts.",
    sources: [{ doc: "CMM-2025", paragraph: "2.2" }, { doc: "PARAS-MANUAL", paragraph: "5.3 and 7.1" }],
  },
  {
    number: 27,
    question: "From which day do you count the reports after a cyber incident: the day you reported it, or the day someone told you of it? The table names both. Only the forensic report is clearly counted from the day of reporting.",
    choice: "Enter the earlier day.",
    why: "It gives the earliest dates.",
    sources: [{ doc: "CYBER-2024", paragraph: "Annexure O, part B, 3.3 and 4.3" }],
  },
  {
    number: 28,
    question: "Will you follow the framework's time limits for software updates: {patch-high} for serious ones, {patch-moderate} for moderate and {patch-low} for minor? The rule stands in a row for larger market bodies only, but SEBI's questions and answers speak of all firms.",
    choice: "Follow the time limits.",
    why: "It is the stricter reading, and SEBI's own answers speak of all firms.",
    sources: [{ doc: "CYBER-2024", paragraph: "PR.MA guidelines 8 to 11" }, { doc: "CYBER-FAQ-2025", paragraph: "Question 17" }],
  },
  {
    number: 29,
    question: "Must your cloud data stay in India today? SEBI put that rule of the cyber framework on hold in December 2024. The cloud framework has a similar rule (Principle 3), and SEBI did not say that it is on hold too.",
    choice: "Keep the data in India.",
    why: "SEBI put only the cyber framework's rule on hold.",
    sources: [{ doc: "CLOUD-2023", paragraph: "Principle 3" }, { doc: "CYBER-2024", paragraph: "PR.DS.S2" }],
  },
  {
    number: 30,
    question: "Which rules of the cyber framework is your firm exempt from? Tables 25 and 26 free a firm from many of them only if it has joined the market SOC. A small firm that does not have to join, or a firm that uses another SOC, may not be exempt.",
    choice: "Count no exemption until you have checked both tables for your firm.",
    why: "The tables free only firms that have joined the market SOC.",
    sources: [{ doc: "CYBER-2024", paragraph: "8.1 and 8.2, Tables 25 and 26" }, { doc: "CYBER-APR-2025", paragraph: "2.6" }],
  },
  {
    number: 31,
    question: "If you self-certify, do you still need a full cyber audit each year? SEBI's framework asks only for the security test (VAPT). CERT-In's audit guidelines, which SEBI tells firms to follow, say an audit at least once a year.",
    choice: "Have one each year.",
    why: "It is the stricter reading, and it meets both texts.",
    sources: [{ doc: "CYBER-2024", paragraph: "4.4.6" }, { doc: "CYBER-AUG-2025", paragraph: "8" }, { doc: "CERTIN-AUDIT-2025", paragraph: "13.1.2(i)" }],
  },
  {
    number: 32,
    question: "Section 12AA of the money-laundering Act asks for extra checks before some large cash, foreign exchange and other transactions. Has the government set the amounts? We found none in the Rules.",
    choice: "Do the higher-risk checks for any very large transaction.",
    why: "The Act already asks for the checks. Only the amounts are missing.",
    sources: [{ doc: "PMLA", paragraph: "Section 12AA" }],
  },
  {
    number: 33,
    question: "Must your firm follow SEBI's advisory of {issued CYBER-AI-2026} on AI tools, and the one of {issued GMP-2026} on grey market premiums? SEBI calls them advice, but cites its powers under section 11(1) in both. The first says 'shall' in several points.",
    choice: "Treat both as required.",
    why: "It is the stricter reading.",
    sources: [{ doc: "CYBER-AI-2026", paragraph: "Subject, E, F and Annexure A" }, { doc: "GMP-2026", paragraph: "5 and 6" }],
  },
  {
    number: 34,
    question: "How often must a small-size or mid-size firm review its crisis plan? Table 15 says every year. A footnote to RS.IM says once in {crisis-plan-other}.",
    choice: "Review it every year.",
    why: "It meets both texts.",
    sources: [{ doc: "CYBER-2024", paragraph: "Table 15 row 15; RS.IM guideline 1 and footnote 32" }],
  },
  {
    number: 35,
    question: "How often may you charge a performance fee? SEBI says 'the frequency shall not be less than quarterly'. That can mean at most once a quarter, or at least once a quarter.",
    choice: "Do not charge it more often than once a quarter.",
    why: "It is the reading that costs the client less. In SEBI's own example the fee is charged once a year.",
    sources: [{ doc: "MC-2025", paragraph: "6.1.3.6" }],
  },
  {
    number: 37,
    question: "May a client take out part of their money if less than {minimum-investment} is left? The Regulations do not say. SEBI's questions and answers say that {minimum-investment} must stay, but also that they are not a legal document. For PRIM, with its minimum of {prim-minimum}, nothing is said.",
    choice: "Do not pay out a part that leaves less than the minimum. The client can still close the whole account.",
    why: "It is the stricter reading, and the only answer SEBI has given.",
    sources: [{ doc: "PMS-FAQ-2024", paragraph: "Questions 15 and 16" }, { doc: "PMS-FAQ-2020", paragraph: "Questions 11 and 12" }, { doc: "REG-2026", paragraph: "16(3) and 33(1)" }],
  },
  {
    number: 38,
    question: "Must every later payment by a client also reach {minimum-investment}? The 2020 Regulations speak of 'fresh investments by existing clients'. The Master Circular speaks only of the first payment. The 2026 Regulations drop both phrases.",
    choice: "Do not accept a later payment below {minimum-investment}.",
    why: "It is the stricter reading. An example in SEBI's questions and answers shows a smaller later payment, so SEBI may well allow it.",
    sources: [{ doc: "REG-2020", paragraph: "23(2), first proviso" }, { doc: "MC-2025", paragraph: "2.5.1.1" }, { doc: "REG-2026", paragraph: "16(3)" }, { doc: "PMS-FAQ-2024", paragraph: "Annexure 1, example" }, { doc: "PMS-FAQ-2020", paragraph: "Question 10" }],
  },
  {
    number: 39,
    question: "Is a fee for a month or a quarter, charged on its first day, an 'up-front' fee? The Regulations ban up-front fees but do not say what the word means.",
    choice: "Treat it as one. Charge a fee only after the period it covers.",
    why: "It is the stricter reading.",
    sources: [{ doc: "REG-2020", paragraph: "22(11), proviso" }, { doc: "REG-2026", paragraph: "15(3)(b)" }, { doc: "MC-2025", paragraph: "6.1.3.1" }],
  },
  {
    number: 40,
    question: "What happens when a client's accreditation ends and the account is below {minimum-investment}? It lasts {accreditation-valid}. SEBI's circular keeps the status 'for the remaining life of that scheme', but a PMS account is not a scheme.",
    choice: "Treat the client as an ordinary client from that day: no new money and no renewal below {minimum-investment}.",
    why: "The exemption is written for an accredited investor, and the client is no longer one.",
    sources: [{ doc: "ACCREDITED-2026", paragraph: "4.1, 4.3 and 4.4" }, { doc: "REG-2026", paragraph: "16(4)" }],
  },
  {
    number: 41,
    question: "May you take over a client account below {minimum-investment} from another portfolio manager? SEBI agreed that such accounts can be moved, but 'subject to' the regulation that sets the minimum.",
    choice: "Do not take it over below {minimum-investment}.",
    why: "The note points back to the minimum and names no exception.",
    sources: [{ doc: "TRANSFER-NOTE", paragraph: "Row 2" }, { doc: "REG-2020", paragraph: "23(2) and 24(1)(b)" }],
  },
  {
    number: 42,
    question: "Do you need the client's consent before you buy units of your own group's mutual fund? SEBI leaves mutual funds out of the limits on your own group, but does not say so for the consent.",
    choice: "Yes. Get the consent.",
    why: "The consent rule names no exception for mutual funds.",
    sources: [{ doc: "MC-2025", paragraph: "3.4.3 and 3.5.1" }, { doc: "REG-2026", paragraph: "15(1)(c)" }],
  },
  {
    number: 44,
    question: "From {regs-2026-start}: must the limits on your own group hold all the time, and does a waiver signed by the client still count? The 2020 Regulations test the limits 'at the time of making investments'. The 2026 Regulations drop these words and ask for an alert system. The Master Circular still allows the waiver.",
    choice: "Yes, all the time. Bring the portfolio back within the limits even if the client signed a waiver.",
    why: "It is the stricter reading. SEBI has not yet updated the Master Circular for the 2026 Regulations.",
    sources: [{ doc: "REG-2020", paragraph: "24(3B)" }, { doc: "REG-2026", paragraph: "17(1)(h) and (j)" }, { doc: "MC-2025", paragraph: "3.5.7" }],
  },
  {
    number: 46,
    question: "By when must your firm be ready for the new central KYC registry? CAMS KRA asked firms to finish by {registry-move-by}. Then the registry put off the start without a new date. A KRA's notice cannot set a legal deadline.",
    choice: "Treat it as late, and finish now.",
    why: "The registry tells firms to start at once. A firm that has not moved when the new system starts cannot upload KYC.",
    sources: [{ doc: "CKYCRR-OCT-2026", paragraph: "6" }, { doc: "CKYCRR-DEC-2026", paragraph: "2 to 4" }, { doc: "CKYCRR-JUL-2026", paragraph: "Important Points 1 and 2" }],
  },
  {
    number: 48,
    question: "Only if you manage an offshore fund: will its tax treatment go on after {regs-2026-start:day before}? The tax law names the 2020 Portfolio Managers Regulations, 'or such other regulations' as the government notifies. We found no notice that names the 2026 Regulations.",
    choice: "Keep filing the report, and ask your tax adviser before {regs-2026-start}.",
    why: "If no notice comes, the fund could lose the treatment on that day.",
    sources: [{ doc: "IT-ACT-2025", paragraph: "Schedule I, 2(e)" }, { doc: "REG-2026", paragraph: "1(2) and 46" }],
  },
  {
    number: 49,
    question: "Does a renewal start the high water mark and the exit load years again? The Regulations call a renewal a fresh investment. The circular counts the mark 'over the life of the investment' and the exit load 'from the date of investment'. It does not mention renewals.",
    choice: "No. Keep the old high water mark and the first investment date after a renewal.",
    why: "It is the stricter reading. The client then pays no fee for making up an old loss, and no exit load after {exit-load-ends}.",
    sources: [{ doc: "REG-2020", paragraph: "24(1)(b)" }, { doc: "REG-2026", paragraph: "16(6)" }, { doc: "MC-2025", paragraph: "6.1.3.6 and 6.1.4.1" }],
  },
  {
    number: 50,
    question: "May you charge your own fee on money that you put in your group's mutual fund, when the fund already takes one? The 2020 Regulations ban 'any direct or indirect benefit' from client money. The 2026 Regulations ban only an 'undue benefit'. Neither speaks of this case.",
    choice: "Do not take both. Leave your group's funds out of your fee, or give the client the fund's fee back.",
    why: "It is the stricter reading. SEBI bans a second fee when one mutual fund buys another.",
    sources: [{ doc: "REG-2020", paragraph: "23(7)" }, { doc: "REG-2026", paragraph: "16(11)" }, { doc: "MC-2025", paragraph: "6.1.3.7" }, { doc: "MF-REGS-2026", paragraph: "Sixth Schedule, 3" }],
  },
  {
    number: 51,
    question: "From {regs-2026-start}: may your firm keep its own money in the same liquid fund account as client money? The 2026 Regulations lift the separation for short-term money in liquid funds. The Master Circular still asks for it there.",
    choice: "No. Keep a liquid fund account for client money only.",
    why: "It is the stricter reading, and it meets both.",
    sources: [{ doc: "REG-2026", paragraph: "17(3)(e) and (f)" }, { doc: "MC-2025", paragraph: "2.2.2 and 2.2.3" }],
  },
  {
    number: 52,
    question: "How long may client money wait in a liquid fund? Both sources say 'short term' and give no number of days.",
    choice: "Set your own limit in days and write it in your policy. Never let money wait past the next quarterly report to the client.",
    why: "Without a number, nobody can check it. The limit is our suggestion, not SEBI's.",
    sources: [{ doc: "MC-2025", paragraph: "2.2.3" }, { doc: "REG-2026", paragraph: "17(3)(f)" }],
  },
  {
    number: 53,
    question: "Do SEBI's rules for 'intermediaries' also bind an AIF? We mean market news, old prices for teaching and the general duties. SEBI's list of intermediaries leaves out venture capital funds and mutual funds, and does not mention AIFs.",
    choice: "Follow them for the AIF too.",
    why: "The AIF Regulations rest on the parts of the SEBI Act that are for intermediaries, among others. So the rules may well bind an AIF, and you would break them without knowing it.",
    sources: [{ doc: "INTERMEDIARIES-REGS", paragraph: "2(1)(g)" }, { doc: "AIF-REGS", paragraph: "opening words" }, { doc: "RUMOUR-FAQ-2012", paragraph: "(i)" }, { doc: "SURVEILLANCE-2026", paragraph: "Addressees" }, { doc: "PRICE-DATA-2026", paragraph: "Addressees" }],
  },
  {
    number: 54,
    question: "Has the compliance officer of your AIF's manager passed the NISM exam Series III-C (Fund)? From {aif-compliance-certificate-date} nobody may stay in that job without it.",
    choice: "Treat the date as final. Without a certificate by then, appoint someone who has it.",
    why: "SEBI gave no longer time that we could find, and the date is close.",
    sources: [{ doc: "AIF-MC-2026", paragraph: "17.1.1(b) and (c)" }],
  },
  {
    number: 56,
    question: "If your firm runs a PMS beside its AIF: may the PMS advise its clients on companies that the AIF invests in? The AIF rules forbid the manager 'advisory services' on them, except in a co-investment.",
    choice: "Give no such advice. Before each investment by the AIF, check it against what the PMS advises on.",
    why: "The text does not say whether managing a client's portfolio also counts as advice.",
    sources: [{ doc: "AIF-REGS", paragraph: "20(15)" }],
  },
];

export const OPEN_QUESTIONS = fillAll(RAW_OPEN_QUESTIONS, filler(ALL_ITEMS));

export const RAW_ANSWERED_QUESTIONS: readonly AnsweredQuestion[] = [
  {
    number: 2,
    question: "Is the Compliance Monitoring Module submission due once a year?",
    answer: "Yes. SEBI's letter of {issued CMM-2025} says so, and gives the deadline. Question 26 is about a newer text with a shorter time.",
    sources: [{ doc: "CMM-2025", paragraph: "2.1", quote: "Portfolio Managers shall make the required submissions on CMM on annual basis." }],
  },
  {
    number: 9,
    question: "Which format does the Disclosure Document have from {regs-2026-start}, until SEBI issues a new one?",
    answer: "The present one, of {issued DD-2025}, sent in digital form. The 2026 Regulations keep old circulars in use. Check that it also covers everything listed in 15(2)(c).",
    sources: [
      { doc: "REG-2026", paragraph: "46(3)", quote: "circulars issued thereunder by the Board shall be deemed to be a reference to the corresponding provisions of these regulations" },
      { doc: "REG-2026", paragraph: "15(2)(a)", quote: "a Disclosure Document in digital format along with a disclosure document certificate in the format as may be specified by the Board from time to time" },
      { doc: "DD-2025", paragraph: "2.1", quote: "along with template is given in Annexure-I" },
    ],
  },
  {
    number: 18,
    question: "Does the first day of the KYC clean-up count?",
    answer: "This is now part of question 5, which asks it for every period.",
    partOf: 5,
    sources: [],
  },
  {
    number: 19,
    question: "Who sends KYC to the central registry: your firm, or the KRA?",
    answer: "Either way counts. When the KRA sends it on, the government order treats that as your firm's own upload.",
    sources: [{ doc: "SO-4697", paragraph: "(a)", quote: "shall be deemed to be an upload by the reporting entity on the CKYCRR" }],
  },
  {
    number: 20,
    question: "Must you keep paper KYC documents?",
    answer: "Yes. The Regulations tell you to keep them, and the KRA may ask for them at any time. SEBI's circular says only that paper 'would not be necessary'.",
    sources: [
      { doc: "KRA-REGS", paragraph: "16(a)", quote: "and retain the physical KYC documents" },
      { doc: "KRA-REGS", paragraph: "16(aa)", quote: "shall furnish the physical KYC documents or authenticated copies thereof to the KRA, whenever so desired by the KRA" },
      { doc: "KYC-MC-2023", paragraph: "87", quote: "keeping physical records would not be necessary" },
    ],
  },
  {
    number: 36,
    question: "May a co-investment firm charge an up-front fee?",
    answer: "No. The ban stands in the Regulations, and co-investment is not among the exceptions they list. The Master Circular lifts only its own rules on fees.",
    sources: [
      { doc: "REG-2020", paragraph: "22(11), proviso", quote: "no up-front fees shall be charged by the portfolio manager directly or in-directly to the clients" },
      { doc: "REG-2026", paragraph: "13", quote: "All other provisions of these regulations except the following provisions" },
      { doc: "MC-2025", paragraph: "6.1.3.5", quote: "The provisions with respect to fees and charges shall not be applicable to Co-investment services" },
    ],
  },
  {
    number: 43,
    question: "Until {regs-2026-start:day before}: may the agreement with a large value accredited investor leave out the points listed in regulation 22(2)?",
    answer: "No. The exemption names only Schedule IV. The points in regulation 22(2) stand apart from it.",
    sources: [
      { doc: "REG-2020", paragraph: "22(1), proviso", quote: "the contents of agreement specified under Schedule IV of these regulations shall not apply to the agreement between the portfolio managers and the large value accredited investors" },
      { doc: "REG-2020", paragraph: "22(2)", quote: "The agreement between the portfolio manager and the client shall, inter alia, include the following" },
    ],
  },
  {
    number: 45,
    question: "After a transfer of the PMS business, must every client sign a fresh set of documents?",
    answer: "Yes. SEBI's later answer says so. Its first answers still let the agreement run until it ended.",
    sources: [{ doc: "TRANSFER-NOTE-2", paragraph: "6", quote: "Pursuant to transfer of PMS business, fresh set of documents required to be executed with transferee PMS." }],
  },
  {
    number: 47,
    question: "How often must you check clients against the terrorism lists?",
    answer: "Every day. The Home Ministry's order says so, and SEBI passes it on for strict compliance. SEBI's own words, 'on a regular basis', do not change that.",
    sources: [
      { doc: "UAPA-ORDER-2021", paragraph: "5.1(i)", quote: "run a check on the given parameters on a daily basis" },
      { doc: "AML-MC-2024", paragraph: "55", quote: "Government of India has outlined a procedure through an order dated February 02, 2021 (Annexure 1) for strict compliance" },
    ],
  },
  {
    number: 55,
    question: "Must a Category III AIF that uses no leverage still send its custodian the daily leverage report?",
    answer: "Yes. Send it each day, with zero leverage. The rule says 'all Category III AIFs', while the ones before and after it are only for funds that use leverage.",
    sources: [
      { doc: "AIF-MC-2026", paragraph: "7.3.2", quote: "All Category III AIFs shall report to the custodian the amount of leverage at the end of the day (based on closing prices), by the end of next working day" },
      { doc: "AIF-MC-2026", paragraph: "7.4", quote: "All Category III AIFs which employ leverage shall" },
    ],
  },
  {
    number: 57,
    question: "Does your AIF need its own FATCA and CRS report, next to the one of the PMS firm?",
    answer: "Yes, as a rule. The tax rules look at each entity, and a fund that mainly invests and is run by a manager is an 'investment entity' of its own. It is free if its trustee reports for it, or if another exception in 238(5) fits. Check that list with your tax adviser.",
    sources: [
      { doc: "IT-RULES-2026", paragraph: "238(3), Explanation (c)(B)", quote: "the gross income of which is primarily attributable to investing, reinvesting, or trading in financial assets, if the entity is managed by another entity" },
      { doc: "IT-RULES-2026", paragraph: "238(5)(h)", quote: "to the extent that the trustee of the trust is a reporting financial institution and reports all information required to be reported under rule 239" },
    ],
  },
  {
    number: 58,
    question: "Does your AIF need its own insider trading code?",
    answer: "Yes, if it handles price-sensitive information that is not public, as funds that invest in listed companies often do. The rule binds every firm that does, not only intermediaries. In a group, each firm has its own code.",
    sources: [
      { doc: "INSIDER-REGS", paragraph: "9(2)", quote: "of every other person who is required to handle unpublished price sensitive information in the course of business operations shall formulate a code of conduct" },
      { doc: "INSIDER-FAQ-2026", paragraph: "55", quote: "In case of a group, separate code should be adopted for listed company and each of intermediaries, as applicable to the concerned entity" },
    ],
  },
];

export const ANSWERED_QUESTIONS = fillAll(RAW_ANSWERED_QUESTIONS, filler(ALL_ITEMS));
