/* Stop button: tries a proposed action on the rules in force on its date.
   A simulation: it is not connected to any system, and nothing is stored. */
import { isValidDate } from "@/lib/compliance-calendar/dates";
import { formatDate } from "@/lib/compliance-calendar/engine";
import { EXCHANGE_DAYS } from "@/lib/compliance-calendar/holidays";
import { EARLIEST_DATE, LATEST_DATE } from "@/lib/compliance-calendar/settings";
import type { WorkingCalendar } from "@/lib/compliance-calendar/types";
import { ACTIONS, type Action, type ActionId } from "./actions";
import { answer, asked, check, evaluate, factDate, rulesOn, worst } from "./check";
import { DIGITS, FIELDS } from "./fields";
import { RULES_NOW } from "./approved";
import { forAif, type CaseFacts, type CheckResult, type FieldId, type LabRule, type Verdict } from "./types";

export type { ActionId };

/** How the results are written on the button's page. */
export const STOP_WORD: Record<Verdict, string> = {
  Breach: "Stop",
  "Cannot decide (information missing)": "Cannot decide (information missing)",
  "Needs officer decision": "Needs officer decision",
  "No breach found in these checks": "No breach found in these checks",
};

/* ── what happens next ───────────────────────────────────────────────── */

export const MODES = [
  { id: "log", name: "Log", says: "Write the result down. Never hold anything back." },
  { id: "warn", name: "Warn", says: "Show a warning. A person must confirm before it goes on." },
  { id: "block", name: "Block", says: "Refuse a breach, and also refuse when information is missing." },
] as const;
export type ModeId = (typeof MODES)[number]["id"];

export interface Outcome { goesOn: "yes" | "ask" | "no"; text: string }

const BLOCKED: Record<Verdict, string> = {
  Breach: "Refused. A rule would be broken.",
  "Cannot decide (information missing)": "Refused, because information is missing.",
  "Needs officer decision": "Held until the compliance officer has decided.",
  "No breach found in these checks": "",
};

export function outcome(mode: ModeId, verdict: Verdict): Outcome {
  if (mode === "log") return { goesOn: "yes", text: "Log mode holds nothing back. The result is only written in the log, and the action goes on." };
  if (verdict === "No breach found in these checks") return { goesOn: "yes", text: "The action goes on." };
  if (mode === "warn") return { goesOn: "ask", text: "A warning is shown. The action goes on only if a person confirms it." };
  return { goesOn: "no", text: BLOCKED[verdict] };
}

/* ── one action ──────────────────────────────────────────────────────── */

export const actionOf = (id: ActionId): Action => ACTIONS.find((a) => a.id === id)!;

/** The questions that matter with these answers. An open question counts. */
export const fieldsToAsk = (id: ActionId, facts: CaseFacts): FieldId[] => actionOf(id).fields.filter((f) => asked(f, facts, null));

/** What was typed, as an answer. Anything unclear is blank, never a guess. */
export function readTyped(field: FieldId, typed: string): string | number {
  const { kind } = FIELDS[field];
  if (kind === "choice" || kind === "date") return typed;
  const text = typed.trim();
  const facts: CaseFacts = DIGITS.test(text) ? { [field]: Number(text.replaceAll(",", "")) } : {};
  return answer(facts, field) ?? "";
}

export interface StopResult extends Omit<CheckResult, "verdict"> {
  verdict: Verdict;
  /** rules for this action that are about something else */
  leftOut: readonly LabRule[];
  /** numbers that do not fit together */
  problems: readonly string[];
  /** an older circular is used after the new Regulations have started */
  mayChange: boolean;
}

export const DATE_LABEL = "Date of the action";
const REGULATIONS = "REG-";

export function tryAction(
  id: ActionId, answers: CaseFacts, on: string,
  { rules = RULES_NOW, cal = EXCHANGE_DAYS }: { rules?: readonly LabRule[]; cal?: WorkingCalendar | null } = {}
): StopResult {
  const action = actionOf(id);
  const ask = fieldsToAsk(id, answers);
  /* an answer to a question that is no longer asked must not count */
  const facts: CaseFacts = Object.fromEntries(Object.entries(answers).filter(([f]) => ask.includes(f as FieldId)));
  const dated = isValidDate(on);
  const missing = [...(dated ? [] : [DATE_LABEL]), ...ask.filter((f) => answer(facts, f) === null).map((f) => FIELDS[f].label)];
  const covered = dated && on >= EARLIEST_DATE && on <= LATEST_DATE;
  const mine = covered ? rulesOn(rules.filter((r) => action.subjects.includes(r.subject)), on) : [];
  const result = check(mine, facts, on, cal);
  const problems = [
    ...(dated && !covered ? [`We hold rules only for dates from ${formatDate(EARLIEST_DATE)} to ${formatDate(LATEST_DATE)}.`] : []),
    ...action.mustFit.filter((m) => evaluate(m.check, facts, cal).value === false).map((m) => m.otherwise),
  ];
  const found: Verdict[] = [
    ...result.results.map((r) => r.verdict),
    missing.length || problems.length || !mine.length ? "Cannot decide (information missing)" : "No breach found in these checks",
  ];
  return {
    ...result,
    verdict: worst(found)!,
    missing: [...new Set([...missing, ...result.missing])],
    leftOut: mine.filter((r) => !result.results.some((x) => x.rule.id === r.id)),
    problems,
    mayChange: dated && on >= factDate("regs-2026-start") && result.results.some((r) => !forAif(r.rule) && r.sources.some((s) => !s.doc.startsWith(REGULATIONS))),
  };
}
