"use client";

import { useId, useState, type ReactNode } from "react";
import { FIRMS, firmsOf } from "@/lib/rule-watch/firms";
import type { Deadline, DraftStep, DutyDraft, Rule } from "@/lib/rule-watch/types";

export const FIELD = { padding: "8px 10px", border: "1.5px solid var(--ink-20)", borderRadius: 8, background: "transparent", color: "inherit", font: "inherit", fontSize: 14, minWidth: 0, width: "100%" } as const;

const KINDS: readonly [Deadline["kind"], string][] = [
  ["after-event", "Some time after an event"],
  ["after-date", "Some time from a date"],
  ["fixed-date", "On a fixed date"],
  ["after-period-end", "Some time after each period ends"],
  ["day-of-next-month", "A day of the next month"],
  ["repeats", "Repeats, with no exact date"],
  ["ongoing", "Always applies, no date"],
  ["not-known", "Date not confirmed"],
];
const UNITS = ["working days", "calendar days", "months", "hours"] as const;
const PERIODS = ["month", "quarter", "financial year"] as const;
const NO_STEP: DraftStep = { action: "", role: "", evidence: "", required: false, daysBefore: null };

const NO_RULE: Rule = { says: "", paragraph: "", quote: "" };

function Labelled({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="stack" style={{ gap: 4, minWidth: 0 }}>
      <label htmlFor={id} style={{ fontSize: 13, fontWeight: 600 }}>{label}</label>
      {children(id)}
    </div>
  );
}

function Text({ label, value, onChange, rows = 1 }: { label: string; value: string; onChange: (v: string) => void; rows?: number }) {
  return (
    <Labelled label={label}>
      {(id) => rows > 1
        ? <textarea id={id} rows={rows} value={value} style={FIELD} onChange={(e) => onChange(e.target.value)} />
        : <input id={id} value={value} style={FIELD} autoComplete="off" onChange={(e) => onChange(e.target.value)} />}
    </Labelled>
  );
}

function Pick<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <Labelled label={label}>
      {(id) => (
        <select id={id} value={value} style={FIELD} onChange={(e) => onChange(e.target.value as T)}>
          {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
        </select>
      )}
    </Labelled>
  );
}

function Day({ label, value, onChange }: { label: string; value: string | null | undefined; onChange: (v: string | null) => void }) {
  return <Labelled label={label}>{(id) => <input id={id} type="date" value={value ?? ""} style={FIELD} onChange={(e) => onChange(e.target.value || null)} />}</Labelled>;
}

const numberOf = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v) : undefined);
const same = <T extends string>(all: readonly T[]) => all.map((x) => [x, x] as const);

/** The officer's own version of a draft. The helper checks it against the
    document again before it is kept. */
export function EditForm({ draft, onChange }: { draft: DutyDraft; onChange: (d: DutyDraft) => void }) {
  const set = (change: Partial<DutyDraft>) => onChange({ ...draft, ...change });
  const d = draft.deadline;
  const due = (change: Partial<Deadline>) => set({ deadline: { ...d, ...change } });
  const counts = d.kind === "after-event" || d.kind === "after-date" || d.kind === "after-period-end";
  const [steps, setSteps] = useState<readonly DraftStep[]>([...draft.steps, NO_STEP]);
  const step = (n: number, change: Partial<DraftStep>) => {
    const next = steps.map((s, i) => (i === n ? { ...s, ...change } : s));
    setSteps(next.at(-1)!.action ? [...next, NO_STEP] : next);
    set({ steps: next.filter((s) => s.action.trim()) });
  };
  const [rules, setRules] = useState<readonly Rule[]>([...draft.more, NO_RULE]);
  const rule = (n: number, change: Partial<Rule>) => {
    const next = rules.map((r, i) => (i === n ? { ...r, ...change } : r));
    setRules(next.at(-1)!.says ? [...next, NO_RULE] : next);
    set({ more: next.filter((r) => r.says.trim()) });
  };
  return (
    <div className="stack" style={{ gap: 12 }}>
      <Text label="Title" value={draft.title} onChange={(title) => set({ title })} />
      <Text label="Main rule" value={draft.duty} rows={3} onChange={(duty) => set({ duty })} />
      <Text label="Exact words from the document" value={draft.quote} rows={3} onChange={(quote) => set({ quote })} />
      <fieldset className="row wrap" style={{ border: 0, padding: 0, gap: "6px 16px" }}>
        <legend style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Whom it binds</legend>
        {FIRMS.map((f) => (
          <label key={f.id} className="row" style={{ gap: 6, fontSize: 14 }}>
            <input type="checkbox" checked={firmsOf(draft).includes(f.id)} onChange={(e) => set({ firms: FIRMS.map((x) => x.id).filter((x) => (x === f.id ? e.target.checked : firmsOf(draft).includes(x))) })} />
            {f.name}
          </label>
        ))}
      </fieldset>
      <div className="grid cols-2" style={{ gap: 12, alignItems: "start" }}>
        <Text label="Paragraph" value={draft.paragraph} onChange={(paragraph) => set({ paragraph })} />
        <Text label="Who it applies to" value={draft.who} onChange={(who) => set({ who })} />
        <Pick label="Deadline" value={d.kind} options={KINDS} onChange={(kind) => set({ deadline: { ...d, kind, unit: d.unit ?? "working days", every: d.every ?? "month" } })} />
        {counts ? <Text label="How many" value={d.amount === undefined ? "" : String(d.amount)} onChange={(v) => due({ amount: numberOf(v) })} /> : null}
        {counts ? <Pick label="Of what" value={d.unit ?? "working days"} options={same(d.kind === "after-event" ? UNITS : UNITS.slice(0, 3))} onChange={(unit) => due({ unit })} /> : null}
        {d.kind === "after-event" ? <Text label="The clock starts when" value={d.event ?? ""} onChange={(event) => due({ event })} /> : null}
        {d.kind === "after-event" ? <Text label="Working days that must go by first, if any" value={d.waitWorkingDays === undefined ? "" : String(d.waitWorkingDays)} onChange={(v) => due({ waitWorkingDays: numberOf(v) })} /> : null}
        {d.kind === "after-date" ? <Day label="Counted from" value={d.countFrom} onChange={(v) => due({ countFrom: v ?? undefined })} /> : null}
        {d.kind === "fixed-date" ? <Day label="Date" value={d.date} onChange={(v) => due({ date: v ?? undefined })} /> : null}
        {d.kind === "after-period-end" || d.kind === "repeats" ? <Pick label="Each" value={d.every ?? "month"} options={same(PERIODS)} onChange={(every) => due({ every })} /> : null}
        {d.kind === "day-of-next-month" ? <Text label="Day of the month" value={d.day === undefined ? "" : String(d.day)} onChange={(v) => due({ day: numberOf(v) })} /> : null}
        <Day label="Starts on (leave empty if the document does not say)" value={draft.startsOn} onChange={(startsOn) => set({ startsOn })} />
      </div>
      <Text label="Words that give the deadline, if they are not in the words above" value={draft.deadlineQuote ?? ""} rows={2} onChange={(v) => set({ deadlineQuote: v || null })} />
      <Text label="Words that give the start date" value={draft.startQuote ?? ""} rows={2} onChange={(v) => set({ startQuote: v || null })} />
      <fieldset className="stack" style={{ border: 0, padding: 0, gap: 10 }}>
        <legend style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>More rules in this duty, each with its own words. Empty the rule to remove it</legend>
        {rules.map((r, n) => (
          <div key={n} className="grid cols-3" style={{ gap: 8, borderTop: "1.5px solid var(--ink-10)", paddingTop: 8 }}>
            <Text label={`Rule ${n + 2}`} rows={2} value={r.says} onChange={(says) => rule(n, { says })} />
            <Text label={`Rule ${n + 2}: exact words`} rows={2} value={r.quote} onChange={(quote) => rule(n, { quote })} />
            <Text label={`Rule ${n + 2}: paragraph`} value={r.paragraph} onChange={(paragraph) => rule(n, { paragraph })} />
          </div>
        ))}
      </fieldset>
      <fieldset className="stack" style={{ border: 0, padding: 0, gap: 10 }}>
        <legend style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Steps. Empty the action to remove a step</legend>
        {steps.map((s, n) => (
          <div key={n} className="grid cols-4" style={{ gap: 8, borderTop: "1.5px solid var(--ink-10)", paddingTop: 8 }}>
            <Text label={`Step ${n + 1}: action`} rows={2} value={s.action} onChange={(action) => step(n, { action })} />
            <Text label="Role" value={s.role} onChange={(role) => step(n, { role })} />
            <Text label="Evidence to keep" rows={2} value={s.evidence} onChange={(evidence) => step(n, { evidence })} />
            <Text label="Working days before the deadline" value={s.daysBefore === null ? "" : String(s.daysBefore)} onChange={(v) => step(n, { daysBefore: numberOf(v) ?? null })} />
          </div>
        ))}
      </fieldset>
    </div>
  );
}
