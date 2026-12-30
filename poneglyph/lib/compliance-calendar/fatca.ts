/* Compliance Calendar: FATCA and CRS. Under these rules, financial firms tell
   the Income Tax Department about clients who pay tax in another country. Only
   a "Reporting Financial Institution" sends the yearly report. Rule 238(5)(f)
   may leave a PMS firm out, so an officer must decide (question 22). */
import { NOTHING_TO_FILE, TAX_PORTAL } from "./filing-places";
import { finishDays, finishWeeks, sameDay, step, type AppliesTo, type RawItem } from "./types";

const EVERY_PMS: AppliesTo = { who: "Every registered PMS", decidedBy: null };
const ONLY_RFI: AppliesTo = { who: "Only a PMS that is a Reporting Financial Institution", decidedBy: null };

/** The firm question about the client's own name. The duty stays on the page, whatever the answer. */
const MAYBE_EXEMPT: RawItem["maybeExempt"] = {
  question: "client-name-only",
  answers: ["yes"],
  label: "Probably exempt, confirm with your tax adviser",
  why: "You said all client money and securities are in the client's own name, and portfolio management is your only such business. Rule 238(5)(f) leaves out firms like that. Confirm it with your tax adviser and keep a signed note.",
};

const CO = "Compliance officer";
const OPS = "Operations";
const ONBOARD = "Client onboarding team";
const DIRECTOR = "Designated Director";

export const FATCA_ITEMS: readonly RawItem[] = [
  {
    id: "fatca-form-166",
    title: "Yearly FATCA and CRS report (Form 166)",
    type: "Regular filing",
    duty: "If your firm is a Reporting Financial Institution, send Form 166 to the Income Tax Department by {period} for the calendar year before. If there is no client account to report, send a nil statement. The tax rules leave out a firm that only gives advice, manages portfolios or places trades for clients whose money and securities are in the client's own name at another institution. Such a firm does not send this report, so decide this first.",
    sources: [
      { doc: "FATCA-NOV-2026", paragraph: "4 and 5", quote: "all registered intermediaries, who are RFI, shall take the necessary steps to ensure compliance with Rules 238 to 240 of the IT Rules, 2026" },
      { doc: "IT-RULES-2026", paragraph: "Rule 239(9): the date", quote: "for every calendar year by the 31st day of May following that year" },
      { doc: "IT-RULES-2026", paragraph: "Rule 239(8): nil report", quote: "a nil statement shall be furnished by the reporting financial institution" },
      { doc: "IT-RULES-2026", paragraph: "Rule 239(11): who signs, and registration", quote: "the name, designation and communication details of the Designated Director and the Principal Officer and obtain a registration number" },
      { doc: "IT-RULES-2026", paragraph: "Rule 238(5)(f): who is left out", quote: "an investment entity established in India that is a financial institution only because it" },
      { doc: "IT-RULES-2026", paragraph: "Rule 238(5)(f), last part: whose name the assets are in", quote: "a customer for the purposes of investing, managing, or administering funds or securities deposited in the name of the customer with a financial institution" },
      { doc: "IT-RULES-2026", paragraph: "Rule 238(3) and (8): who is covered", quote: "a financial institution (other than a non-reporting financial institution) which is resident in India" },
      { doc: "IT-ACT-2025", paragraph: "Section 508(1)(k) and (2)", quote: "shall be furnished for such period, within such time and in the form and manner, as may be prescribed" },
    ],
    period: { kind: "after-calendar-year", month: 5, day: 31 },
    startsOn: null,
    appliesTo: ONLY_RFI,
    steps: [
      step("decide", "Decide with a tax adviser whether your firm is a Reporting Financial Institution, and write down why", CO, "Signed note with reasons"),
      step("register", "If you are one: give the tax department the names of your Designated Director and Principal Officer, and get a registration number", CO, "Registration number", ["decide"], "Required by SEBI"),
      step("review", "If you are one: check which client accounts must be reported, and collect the year's figures", OPS, "List of accounts checked", ["decide"], "Required by SEBI"),
      step("submit", "If you are one: sign and send Form 166, or a nil statement if there is no account to report", DIRECTOR, "Acknowledgement and office copy", ["register", "review"], "Required by SEBI"),
    ],
    timing: { decide: finishWeeks(16), register: finishWeeks(12), review: finishWeeks(6), submit: finishDays(5) },
    filing: TAX_PORTAL,
    label: "Required by SEBI",
    status: "Needs officer decision",
    lastTime: "If you are one, check that the report for {last covers} was sent. It was due by {last due}.",
    notes: [
      "NOT VERIFIED (unofficial copy): the tax department's guidance note of July 2026 says the same in paragraphs 2.3.3, 2.5(f) and 6.20 and in questions 11 and 45. This duty rests on the official tax rules, not on that copy.",
    ],
    maybeExempt: MAYBE_EXEMPT,
    openQuestions: [22],
  },
  {
    id: "fatca-correct-report",
    title: "Correct a mistake in the FATCA and CRS report",
    type: "Regular filing",
    duty: "If you find a mistake in a Form 166 you sent, tell the Income Tax Department within {period} and send the correct details.",
    sources: [
      { doc: "IT-ACT-2025", paragraph: "Section 508(8)", quote: "becomes aware of any inaccuracy in the information provided, he shall within ten days, inform the prescribed income-tax authority" },
      { doc: "FATCA-NOV-2026", paragraph: "5", quote: "all registered intermediaries, who are RFI, shall take the necessary steps to ensure compliance with Rules 238 to 240 of the IT Rules, 2026" },
    ],
    period: { kind: "after-event", event: "The firm found a mistake in a report it sent", amount: 10, unit: "calendar days", plainDays: true },
    startsOn: null,
    appliesTo: ONLY_RFI,
    steps: [
      step("note", "Write down the mistake and the day you found it", OPS, "Dated note"),
      step("correct", "Tell the tax department and send the correct details", DIRECTOR, "Acknowledgement of the correction", ["note"]),
    ],
    timing: { note: sameDay, correct: finishDays(2) },
    filing: TAX_PORTAL,
    label: "Required by law",
    status: "Needs officer decision",
    notes: [
      "If the tax department tells you about a defect, you have {tax-defect} from its notice (section 508(5)).",
      "If it asks for a report you did not send, the notice gives you up to {tax-notice} (section 508(7)).",
    ],
    maybeExempt: MAYBE_EXEMPT,
    openQuestions: [22],
  },
  {
    id: "fatca-self-certification",
    title: "Get each client's tax declaration and upload it to the KRA",
    type: "Regular filing",
    duty: "Get a signed FATCA and CRS declaration from each client that says where the client pays tax. Check that it fits the KYC papers. Upload it to the KRA, and update it when the client reports a change. The firm alone is responsible for this.",
    sources: [
      { doc: "FATCA-NOV-2026", paragraph: "7", quote: "Registered intermediaries shall upload the FATCA and CRS certification obtained from clients onto the systems of the KYC Registration Agencies (KRAs)." },
      { doc: "FATCA-NOV-2026", paragraph: "8", quote: "The onus of obtaining and reporting the FATCA and CRS certification and related compliances shall lie solely with the respective intermediaries." },
      { doc: "FATCA-FEB-2024", paragraph: "3, 5 and 6", quote: "shall update the self-certification, as and when, there is a change reported by the client" },
      { doc: "KYC-NOV25-2026", paragraph: "3.1.2 (new paragraph 84)", quote: "Foreign Account Tax Compliance Act (FATCA) and Common Reporting Standard (CRS) related information" },
    ],
    period: { kind: "ongoing", note: "These two circulars give no number of days. For a new client, the KYC upload to the KRA is due within {kyc-upload-kra.period} and includes these details from {kyc-nov25-start}." },
    startsOn: null,
    appliesTo: EVERY_PMS,
    steps: [
      step("collect", "Collect the signed declaration when the account is opened", ONBOARD, "Signed declaration", [], "Required by SEBI"),
      step("compare", "Compare it with the client's KYC papers", ONBOARD, "Completed check", ["collect"], "Required by SEBI"),
      step("upload", "Upload it to the KRA", OPS, "KRA acknowledgement", ["compare"], "Required by SEBI"),
      step("update", "Ask for a new declaration when a client reports a change, and upload it", OPS, "New declaration and KRA acknowledgement", [], "Required by SEBI"),
    ],
    filing: [{ kind: "named", text: "On your KRA's system.", source: { doc: "FATCA-NOV-2026", paragraph: "7" } }],
    label: "Required by SEBI",
    status: "Checked against official text",
    notes: [
      "The February 2024 circular asked only Reporting Financial Institutions to upload. The November 2026 circular says 'registered intermediaries', so we show this to every PMS firm.",
      "For the upload deadline, see 'Upload a new client's KYC to the KRA'.",
    ],
  },
  {
    id: "fatca-systems",
    title: "Update client forms and systems for the 2026 tax rules",
    type: "New rule",
    duty: "Update your onboarding and KYC process for the 2026 tax rules. Record whether each tax declaration is valid, the role of each person who controls a client entity, the type of account, and whether the account is old or new. If you send Form 166, update that software too.",
    sources: [
      { doc: "FATCA-NOV-2026", paragraph: "6", quote: "Registered intermediaries shall incorporate AEOI reporting and due diligence requirements into their customer onboarding and Know Your Customer (KYC) frameworks" },
      { doc: "FATCA-NOV-2026", paragraph: "6.1 to 6.4", quote: "Self-certification collection procedures to capture the validity indicator" },
      { doc: "IT-RULES-2026", paragraph: "Rule 239(12)(b)", quote: "Every reporting financial institution shall maintain information in respect of financial accounts" },
      { doc: "IT-RULES-2026", paragraph: "Rule 240(4), (6) and (7): checks on new accounts", quote: "the reporting financial institution shall obtain a self-certification, which may be part of the account opening documentation" },
    ],
    period: { kind: "ongoing", note: "SEBI's circular of {issued FATCA-NOV-2026} gives no last date. The tax rules have applied since {tax-rules-start}, so do this now." },
    startsOn: null,
    appliesTo: EVERY_PMS,
    change: {
      oldRule: "Rules 114F to 114H and Form 61B under the 1962 tax rules.",
      newRule: "Rules 238 to 240 and Form 166 under the 2026 tax rules, with new details to record.",
    },
    steps: [
      step("forms", "Add the new details to the client declaration and onboarding forms", ONBOARD, "Updated forms", [], "Required by SEBI"),
      step("records", "Add the new fields to your client records", OPS, "Updated client records", [], "Required by SEBI"),
      step("software", "If you send Form 166: update the software that makes the file", OPS, "Test file with all fields filled", [], "Required by SEBI"),
    ],
    filing: NOTHING_TO_FILE,
    label: "Required by SEBI",
    status: "Needs officer decision",
    notes: ["Paragraph 6 names all registered intermediaries, but ties the details to what each firm must report. How much applies to you depends on the question for the compliance officer below."],
    openQuestions: [22],
  },
];
