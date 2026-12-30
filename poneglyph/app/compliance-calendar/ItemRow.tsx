"use client";

import { createContext, useContext, useId, useState, type ReactNode } from "react";
import {
  alsoFor,
  deadlineAfter,
  laterDeadlines,
  exemption,
  formatDate,
  HOLIDAYS_NOT_CHECKED,
  noDateText,
  shownBecauseUnsure,
  versionOn,
  weekday,
  type DatedEntry,
  type Due,
  type EventDue,
  type FirmAnswers,
} from "@/lib/compliance-calendar/engine";
import { isValidDate } from "@/lib/compliance-calendar/dates";
import { HELPER } from "@/app/new-rules/helper";
import { EXCHANGE_DAYS } from "@/lib/compliance-calendar/holidays";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { OPEN_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import { sayAmount } from "@/lib/compliance-calendar/prepare";
import { EARLIEST_DATE, LATEST_DATE } from "@/lib/compliance-calendar/settings";
import { SOURCES } from "@/lib/compliance-calendar/sources";
import {
  EXPECTED,
  MAY_CHANGE_NOTE,
  NOT_CONFIRMED,
  type CalendarItem,
  type ISODate,
  type Step,
} from "@/lib/compliance-calendar/types";
import { planSteps, timingText, type PlannedStep } from "@/lib/compliance-calendar/plan";
import {
  aimFor,
  coversText,
  forceText,
  inForceText,
  lastTimeText,
  nextEntry,
  plainDaysText,
  rowLabel,
  rowSteps,
  stepDateText,
  whenText,
  withinText,
  type BigChange,
  type Row,
} from "@/lib/compliance-calendar/view";
import { doneFor } from "@/lib/compliance-calendar/done";
import { DEMO_DATA, isDemoData, markedTitle } from "@/lib/rule-watch/demo-data";
import { DoneBox, useDone } from "./done";
import { inputStyle } from "./inputStyle";

/** Every item on the page, to find older and newer versions of a rule. */
export const AllItems = createContext<readonly CalendarItem[]>(ALL_ITEMS);

const TEXT = { fontSize: 14, lineHeight: 1.6 } as const;

export const inRange = (d: string) => isValidDate(d) && d >= EARLIEST_DATE && d <= LATEST_DATE;
export const RANGE_TEXT = `Choose a date from ${formatDate(EARLIEST_DATE)} to ${formatDate(LATEST_DATE)}.`;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="stack" style={{ gap: 5 }}>
      <h4 className="mono-label dim60" style={{ fontSize: 12 }}>{label}</h4>
      <div style={TEXT}>{children}</div>
    </div>
  );
}

/** The date, and everything that makes it less than certain. */
function DueNotes({ due, today }: { due: Due; today: ISODate }) {
  return (
    <div className="stack" style={{ gap: 6 }}>
      <p>
        <b>{weekday(due.due)} {formatDate(due.due)}</b> ({whenText(today, due.due)})
      </p>
      {due.suggested ? (
        <p>
          That is not a working day.{" "}
          {due.suggested >= today
            ? `Aim for ${weekday(due.suggested)} ${formatDate(due.suggested)} (our suggestion).`
            : "The last working day before it has passed, so act now."}
        </p>
      ) : null}
      {due.certainty ? <p><b>{due.certainty}.</b>{due.basis ? ` Based on: ${due.basis}.` : ""}</p> : null}
      {due.other ? (
        <p>
          Other reading: {due.other.due ? `${formatDate(due.other.due)}. ${due.other.text}.` : due.other.text}
        </p>
      ) : null}
      {due.holidays ? (
        <p>
          We count Monday to Friday. If stock exchange holidays are left out ({new Intl.ListFormat("en-GB").format(due.holidays.names)}), the date is {formatDate(due.holidays.due)}.
        </p>
      ) : null}
      {due.holidaysChecked === false ? <p>{HOLIDAYS_NOT_CHECKED}</p> : null}
    </div>
  );
}

/** Asks when it happened, then shows the deadline. */
function EventDate({
  item,
  today,
  date,
  setDate,
  result,
  used,
}: {
  item: CalendarItem;
  today: ISODate;
  date: string;
  setDate: (d: string) => void;
  result: EventDue | null;
  /** the version of the rule that was in force on that date */
  used: CalendarItem;
}) {
  const id = useId();
  if (item.period.kind !== "after-event") return null;
  if (item.period.unit === "hours") {
    return (
      <Field label="Deadline">
        <b>Act now: {item.period.amount} hours from when you noticed.</b> This page does not count hours.
      </Field>
    );
  }
  return (
    <div className="stack" style={{ gap: 10 }}>
      <label htmlFor={id} style={TEXT}>
        <b>{item.period.event}.</b> When did this happen?
      </label>
      <div>
        <input
          id={id}
          type="date"
          min={EARLIEST_DATE}
          max={LATEST_DATE}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          style={inputStyle}
        />
      </div>
      <div aria-live="polite" style={TEXT}>
        {date && !result ? RANGE_TEXT : null}
        {result?.kind === "date" && result.waitEnds && item.period.waitFirst ? (
          <p style={{ marginBottom: 6 }}>
            {sayAmount(item.period.waitFirst.workingDays, "working days")} end on <b>{weekday(result.waitEnds)} {formatDate(result.waitEnds)}</b>.{" "}
            {item.period.waitFirst.then}
          </p>
        ) : null}
        {result && used !== item ? (
          <p style={{ marginBottom: 6 }}>A different version of this rule covers that date, so it is used here: <b>{used.title}</b>.</p>
        ) : null}
        {/* with several deadlines, say which step the first one is for */}
        {result?.kind === "date" && item.later?.length ? <p>{item.steps[0].action}:</p> : null}
        {result?.kind === "date" ? <DueNotes due={result} today={today} /> : null}
        {result?.kind === "not-in-force" ? (
          <p>
            This rule does not cover that date. It applies{" "}
            {result.startsOn ? `from ${formatDate(result.startsOn)}` : ""}
            {result.endsOn ? `until ${formatDate(result.endsOn)}` : ""}.
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Further deadlines from the same event: how long before a date is entered, the dates after. */
function LaterDates({ item, dates, today }: { item: CalendarItem; dates: ReturnType<typeof laterDeadlines>; today: ISODate }) {
  if (!item.later?.length) return null;
  return (
    <Field label="Also due, counted from the same day">
      <ul className="stack" style={{ gap: 6, listStyle: "none" }} aria-live="polite">
        {dates.length
          ? dates.map((d) => (
              <li key={d.id}>
                {d.what}: <b>{weekday(d.due)} {formatDate(d.due)}</b> ({whenText(today, d.due)}).
                {d.suggested && d.suggested >= today ? ` Not a working day, so aim for ${weekday(d.suggested)} ${formatDate(d.suggested)} (our suggestion).` : null}
              </li>
            ))
          : item.later.map((l) => <li key={l.id}>{l.what}: <b>within {l.within}</b>.</li>)}
      </ul>
    </Field>
  );
}

function FilingField({ item }: { item: CalendarItem }) {
  return (
    <Field label="Where to file">
      <ul className="stack" style={{ gap: 6, listStyle: "none", overflowWrap: "anywhere" }}>
        {(item.filing ?? []).map((f, i) => (
          <li key={i}>
            {f.kind === "none" ? f.text : null}
            {f.kind === "expected" ? <><b>{EXPECTED}. Last checked: {f.lastChecked}.</b> {f.text}</> : null}
            {f.kind === "not-confirmed" ? <><b>{NOT_CONFIRMED}.</b> {f.note}</> : null}
            {f.kind === "named" ? (
              <>
                {f.text}{" "}
                {f.link ? (
                  <a
                    href={f.link.href}
                    {...(f.link.href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
                    style={{ textDecoration: "underline" }}
                  >
                    {f.link.label}
                    {f.link.href.startsWith("http") ? " (opens in a new tab)" : ""}
                  </a>
                ) : null}{" "}
                <span className="dim60">Named in: {SOURCES[f.source.doc].shortName}, {f.source.paragraph}.</span>
              </>
            ) : null}
          </li>
        ))}
      </ul>
    </Field>
  );
}

/** The suggested date for one step, always marked as ours. */
function StepDate({ item, step, plan, finished }: { item: CalendarItem; step: Step; plan: Map<string, PlannedStep>; finished: boolean }) {
  const planned = plan.get(step.id);
  /* after the deadline itself, do not tell anyone to start: it may be done */
  const text = planned
    ? stepDateText(finished ? { ...planned, passed: false } : planned)
    : (timingText(item, step) ?? null);
  if (!text) return null;
  return <><b>{text}</b>{text.endsWith(".") ? " " : ". "}({item.timing![step.id].label})<br /></>;
}

function Details({ item, due, today, answers }: { item: CalendarItem; due: DatedEntry | null; today: ISODate; answers: FirmAnswers }) {
  const items = useContext(AllItems);
  const [happened, setHappened] = useState("");
  const isEvent = item.period.kind === "after-event";
  const [doneDay, setDoneDay] = useState("");
  const dayId = useId();
  /* an event whose clock runs in hours, or without days, has no date box above */
  const askDay = !!item.happens || (item.period.kind === "after-event" && item.period.unit === "hours");
  const eventDay = askDay ? doneDay : happened;
  const used = isEvent && inRange(happened) ? versionOn(items, item, happened) : item;
  const result = isEvent && inRange(happened) ? deadlineAfter(used, happened, EXCHANGE_DAYS) : null;
  const later = result?.kind === "date" ? laterDeadlines(used, happened, EXCHANGE_DAYS) : [];
  const shownDue = result?.kind === "date" ? result : due;
  const plan = planSteps(
    item,
    {
      deadline: shownDue && (shownDue.suggested ?? shownDue.due),
      event: result?.kind === "date" ? happened : null,
      later: new Map(later.map((l) => [l.id, l.suggested ?? l.due])),
    },
    today,
    EXCHANGE_DAYS
  );
  const finished = (s: Step) => {
    const due = later.find((l) => l.id === item.timing?.[s.id]?.of) ?? shownDue;
    return !!due && due.due < today;
  };
  const noDates = item.steps.length > 0 && !plan.size && !item.steps.some((s) => timingText(item, s));
  const showMayChange = !!item.mayChangeFrom && (due?.due ?? today) >= item.mayChangeFrom;
  const notes = [exemption(item, answers)?.why ?? null, lastTimeText(item, today, EXCHANGE_DAYS), plainDaysText(item), ...(item.notes ?? [])].filter((n) => n !== null);
  const note = "note" in item.period ? item.period.note : null;
  const also = alsoFor(item, answers);
  const asked = [...(item.openQuestions ?? []), also?.openQuestion];
  return (
    <div className="stack" style={{ gap: 18, padding: "4px 18px 20px" }}>
      <EventDate item={item} today={today} date={happened} setDate={setHappened} result={result} used={used} />
      <LaterDates item={used} dates={later} today={today} />
      {due ? <Field label="Deadline"><DueNotes due={due} today={today} /></Field> : null}
      {!due && note ? <Field label="Timing">{note}</Field> : null}
      <Field label={`What to do (${item.label})`}>{item.duty}</Field>
      {item.change ? (
        <Field label="What changes">
          <p><b>Old:</b> {item.change.oldRule}</p>
          <p><b>New:</b> {item.change.newRule}</p>
        </Field>
      ) : null}
      <Field label="Steps, in order">
        {noDates ? (
          <p style={{ marginBottom: 8 }}>
            {item.period.kind === "after-event"
              ? "No suggested dates. Start straight away."
              : item.happens
                ? "SEBI gives no number of days. Start straight away."
                : item.period.kind === "ongoing"
                ? "No suggested dates. This already applies, so check it now."
                : "No suggested dates, because there is no confirmed deadline to count back from."}
          </p>
        ) : null}
        {item.steps.length ? (
          <ol className="stack" style={{ gap: 12, paddingLeft: 20 }}>
            {item.steps.map((s) => (
              <li key={s.id}>
                <b>{s.action}</b> ({s.label})
                <br />
                <StepDate item={item} step={s} plan={plan} finished={finished(s)} />
                Who (our suggestion): {s.suggestedRole}
                <br />
                Evidence to keep: {s.evidence}
              </li>
            ))}
          </ol>
        ) : (
          "No steps yet. SEBI has not given the details."
        )}
      </Field>
      {item.steps.length ? <FilingField item={item} /> : null}
      {HELPER ? (
        <Field label="Done?">
          {askDay ? (
            <p style={{ marginBottom: 10 }}><label htmlFor={dayId}>When did it happen?</label>{" "}<input id={dayId} type="date" min={EARLIEST_DATE} max={LATEST_DATE} value={doneDay} onChange={(e) => setDoneDay(e.target.value)} style={inputStyle} /></p>
          ) : null}
          <DoneBox target={doneFor(item, due, today, inRange(eventDay) ? eventDay : null)} />
        </Field>
      ) : null}
      <Field label="Applies to">
        {item.appliesTo.who}
        {also ? <p><b>{also.text}</b>{also.source ? <> {SOURCES[also.source.doc].shortName}, {also.source.paragraph}: <q>{also.source.quote}</q></> : null}</p> : null}
      </Field>
      <Field label="In force">{inForceText(item)}</Field>
      {notes.length || showMayChange ? (
        <Field label="Notes">
          {notes.map((n) => <p key={n}>{n}</p>)}
          {showMayChange ? <p>{MAY_CHANGE_NOTE}.</p> : null}
        </Field>
      ) : null}
      {asked.some(Boolean) ? (
        <Field label="For the compliance officer to decide">
          {OPEN_QUESTIONS.filter((q) => asked.includes(q.number)).map((q) => (
            <div key={q.number} style={{ marginBottom: 8 }}>
              <p>{q.question}</p>
              <p><b>Until you decide:</b> {q.choice} {q.why}</p>
            </div>
          ))}
        </Field>
      ) : null}
      <Field label="Source">
        <ul className="stack" style={{ gap: 8, listStyle: "none" }}>
          {item.sources.map((s) => {
            const doc = SOURCES[s.doc];
            return (
              <li key={s.doc + s.paragraph + (s.quote ?? "")} style={{ overflowWrap: "anywhere" }}>
                <a href={doc.link} target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>
                  {doc.shortName} (opens in a new tab)
                </a>
                , {s.paragraph}. Read from: {doc.readFrom}, {formatDate(doc.checkedOn)}.
                {s.quote ? <><br /><q>{s.quote}</q></> : null}
              </li>
            );
          })}
        </ul>
      </Field>
      <Field label="Status">{item.status}</Field>
    </div>
  );
}

const summaryStyle = { padding: "12px 18px", gap: "6px 18px" } as const;

/** The first column of a row: the date, and how far away it is. */
function Lead({ main, sub }: { main: string; sub?: string }) {
  return (
    <span className="stack" style={{ gap: 2, flex: "0 0 168px" }}>
      <b style={{ fontSize: 14 }}>{main}</b>
      {sub ? <span className="small dim60">{sub}</span> : null}
    </span>
  );
}

export function OpenWord({ open }: { open: boolean }) {
  return (
    <span className="small" aria-hidden style={{ textDecoration: "underline", minWidth: 36 }}>
      {open ? "Close" : "Open"}
    </span>
  );
}

function Tag({ tone, children }: { tone: "at-risk" | "met"; children: ReactNode }) {
  return <span className="chip" data-tone={tone} style={{ whiteSpace: "normal" }}>{children}</span>;
}

/** One line that opens. The whole line is the control. */
export function ItemRow({
  id,
  item,
  entry: given = null,
  prepare = null,
  showSteps = false,
  kind = null,
  today,
  answers,
}: {
  /** for a link from the top of the page */
  id?: string;
  item: CalendarItem;
  entry?: DatedEntry | null;
  /** set on a "Prepare" row: the steps that need action now */
  prepare?: PlannedStep[] | null;
  /** list every step on the row itself */
  showSteps?: boolean;
  kind?: Row["kind"] | null;
  today: ISODate;
  answers: FirmAnswers;
}) {
  const [open, setOpen] = useState(false);
  /* a dated item always shows its date, whichever list it is in */
  const entry = given ?? nextEntry(item, today, EXCHANGE_DAYS);
  const waiting = item.status === "Waiting for SEBI details";
  const covers = entry && !waiting ? coversText(entry) : null;
  const label = rowLabel(item, entry, answers);
  const also = alsoFor(item, answers);
  const { now } = useDone();
  const mark = doneFor(item, entry, today);
  const isDone = !!mark && now.has(mark.key);

  const force = forceText(item, today);
  const started = !!item.startsOn && item.startsOn <= today;
  const ongoing = item.period.kind === "ongoing";
  let lead = (
    <Lead
      main={waiting ? "Waiting for SEBI" : (withinText(item) ?? noDateText(item, today))}
      sub={ongoing && started && !waiting ? `Since ${formatDate(item.startsOn!)}` : undefined}
    />
  );
  let lines: string[] = [];
  let steps: string[] = [];
  if (prepare) {
    const target = entry ? entry.due : item.startsOn!;
    const next = prepare.find((s) => !s.passed) ?? prepare[0];
    lead = prepare.some((s) => s.passed)
      ? <Lead main="Start now" sub={`${entry ? "Due" : "Starts"} ${formatDate(target)}`} />
      : <Lead main={formatDate(next.date)} sub={`${entry ? "Due" : "Starts"} ${formatDate(target)}`} />;
    const due = new Map(prepare.map((s) => [s.step.id, s]));
    steps = rowSteps({ ...item, steps: item.steps.filter((s) => due.has(s.id)) }, due);
    const more = item.steps.length - steps.length;
    if (more) lines = [`${more} more ${more === 1 ? "step" : "steps"} after that. Open to see ${more === 1 ? "it" : "them"}.`];
  } else if (entry && !waiting) {
    lead = <Lead main={formatDate(entry.due)} sub={`${weekday(entry.due)}, ${whenText(today, entry.due)}`} />;
    if (entry.due >= today) {
      const plan = planSteps(item, { deadline: aimFor(entry) }, today, EXCHANGE_DAYS);
      const late = [...plan.values()].find((s) => s.passed);
      if (showSteps) steps = rowSteps(item, plan);
      else if (late) lines = [stepDateText(late)];
    }
  }

  return (
    <details id={id} className="panel" open={open} onToggle={(e) => setOpen(e.currentTarget.open)} style={id ? { scrollMarginTop: 70 } : undefined}>
      <summary className="row wrap" style={summaryStyle}>
        {lead}
        <span className="stack" style={{ gap: 3, flex: "1 1 220px", minWidth: 0 }}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>
            {item.title}
            {covers ? <span className="small dim60" style={{ fontWeight: 400 }}> {covers}</span> : null}
          </span>
          {item.onlyIf ? <span className="small">{item.onlyIf}</span> : null}
          {item.happens ? <span className="small">When: {item.happens}.</span> : null}
          {steps.length ? (
            <span role="list" aria-label="Steps" className="stack" style={{ gap: 3, margin: "2px 0" }}>
              {steps.map((s, n) => <span key={s} role="listitem" className="small">{n + 1}. {s}</span>)}
            </span>
          ) : null}
          {lines.map((l) => <span key={l} className="small">{l}</span>)}
          {/* rows with a start date say so, unless the first column already does */}
          {force && !ongoing && !waiting && !prepare ? <span className="small">{force}</span> : null}
          {!prepare && entry?.suggested && !waiting && entry.suggested >= today ? (
            <span className="small">Not a working day. Aim for {formatDate(entry.suggested)} (our suggestion).</span>
          ) : null}
          {shownBecauseUnsure(item, answers) ? (
            <span className="small dim60">May not apply to you. Applies to: {item.appliesTo.who}.</span>
          ) : null}
          {also ? <span className="small">{also.text}</span> : null}
        </span>
        <span className="row wrap" style={{ gap: 8 }}>
          {isDemoData(item) ? <Tag tone="at-risk">{DEMO_DATA}</Tag> : null}
          {isDone ? <Tag tone="met">Done</Tag> : null}
          {label ? <Tag tone="at-risk">{label}</Tag> : null}
          {kind ? <Tag tone="met">{kind}</Tag> : null}
          <OpenWord open={open} />
        </span>
      </summary>
      {open ? <Details item={item} due={entry} today={today} answers={answers} /> : null}
    </details>
  );
}

/** A day on which new rules start. Opens to show each rule. */
export function StartRow({ change, today, answers }: { change: BigChange; today: ISODate; answers: FirmAnswers }) {
  const [open, setOpen] = useState(false);
  const n = change.items.length;
  return (
    <details
      className="panel"
      open={open}
      onToggle={(e) => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open); }}
    >
      <summary className="row wrap" style={summaryStyle}>
        <Lead main={formatDate(change.date)} sub={`${weekday(change.date)}, ${whenText(today, change.date)}`} />
        <span className="stack" style={{ gap: 3, flex: "1 1 220px", minWidth: 0 }}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>{change.title}</span>
          <span className="small">{n === 1 ? "1 rule" : `${n} rules`}: {change.items.map(markedTitle).join("; ")}.</span>
        </span>
        <span className="row wrap" style={{ gap: 8 }}>
          <Tag tone="met">Rule starts</Tag>
          <OpenWord open={open} />
        </span>
      </summary>
      {open ? (
        <div className="stack" style={{ gap: 10, padding: "4px 12px 14px" }}>
          {change.items.map((i) => <ItemRow key={i.id} item={i} today={today} answers={answers} />)}
        </div>
      ) : null}
    </details>
  );
}
