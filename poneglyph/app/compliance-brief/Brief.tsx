"use client";

import Link from "next/link";
import { useId, useMemo, useState, type ReactNode } from "react";
import { PageHead } from "@/components/ui";
import { useAnswers } from "@/app/compliance-calendar/answers";
import { unknownDone, useDone } from "@/app/compliance-calendar/done";
import { inputStyle } from "@/app/compliance-calendar/inputStyle";
import { inRange, RANGE_TEXT } from "@/app/compliance-calendar/ItemRow";
import { useToday } from "@/app/compliance-calendar/today";
import { buildBrief, type BriefData, type BriefRow, type Cited } from "@/lib/compliance-calendar/brief";
import { countDocuments, countNotObtained, missingText, NOT_CHECKED, NOT_OBTAINED } from "@/lib/compliance-calendar/documents";
import { formatDate, questionsFor } from "@/lib/compliance-calendar/engine";
import { FIRM_QUESTIONS } from "@/lib/compliance-calendar/firm-questions";
import { EXCHANGE_DAYS } from "@/lib/compliance-calendar/holidays";
import { ALL_ITEMS } from "@/lib/compliance-calendar/items";
import { EARLIEST_DATE, LATEST_DATE, WINDOW_MONTHS } from "@/lib/compliance-calendar/settings";
import { LAST_CHECKED } from "@/lib/compliance-calendar/sources";

const LINK = { textDecoration: "underline" } as const;
const FIRM = "Sample firm (made up)";
/** With more letters than this, the printed brief needs smaller type to stay on two pages. Tried by printing. */
const MANY = 14_500;
const letters = ({ overdue, rows, changes, approved, waiting, decisions, sources }: BriefData) =>
  JSON.stringify([
    [...overdue, ...rows].map((r) => [r.title, r.notes, r.steps]),
    changes.map((c) => [c.title, c.duties]),
    approved.map((a) => [a.title, a.notes]),
    waiting,
    decisions.map((d) => [d.question, d.choice]),
    sources.map(({ source: s }) => [s.shortName, s.reference]),
  ]).length;

/** "Source 8 (5.6.6), also 13 and 14" */
function Cite({ cited: { main, also } }: { cited: Cited }) {
  const others = new Intl.ListFormat("en-GB").format(also.map(String));
  const text = main ? `Source ${main.n} (${main.paragraphs.join("; ")})${also.length ? `, also ${others}` : ""}` : `Sources ${others}`;
  return <span className="brief-refs"> {text}</span>;
}

function Part({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="brief-part">
      <h2 id={id} className="display">{title}</h2>
      {hint ? <p>{hint}</p> : null}
      {children}
    </section>
  );
}

function Entry({ row, showKind }: { row: BriefRow; showKind: boolean }) {
  return (
    <li className="brief-row">
      <span className="brief-date">{formatDate(row.date)}{showKind ? <>{" "}<b>{row.kind}</b></> : null}</span>
      <div>
        <b>{row.title}</b>{row.notes.map((n) => <span key={n}>. {n}</span>)}.{" "}
        {row.steps.length ? <ol>{row.steps.map((s) => <li key={s}>{s}</li>)}</ol> : null}
        <Cite cited={row.cited} />
      </div>
    </li>
  );
}

function Body({ brief: b }: { brief: BriefData }) {
  return (
    <>
      <Part title={`Overdue unless done (${b.overdue.length})`} hint="These dates have gone by. Check that each one was done.">
        {b.overdue.length ? <ul className="brief-rows">{b.overdue.map((r) => <Entry key={r.key} row={r} showKind={false} />)}</ul> : <p>Nothing.</p>}
      </Part>
      <Part
        title={`Next ${WINDOW_MONTHS} months, with steps (${b.rows.length})`}
        hint={`Up to and including ${formatDate(b.windowEnd)}. "Prepare" is a step for something later. Dates for steps, and who does them, are our suggestion. A step that names nobody is for the compliance officer.`}
      >
        {b.rows.length ? <ul className="brief-rows">{b.rows.map((r) => <Entry key={r.key} row={r} showKind />)}</ul> : <p>Nothing.</p>}
      </Part>
      <Part title={`Upcoming rule changes (${b.changes.length})`}>
        <ul className="brief-rows brief-wide">
          {b.changes.map((c) => (
            <li key={c.date} className="brief-row">
              <span className="brief-date">{formatDate(c.date)} <b>{c.when}</b></span>
              <div><b>{c.title}</b>. {c.duties.join("; ")}. <Cite cited={c.cited} /></div>
            </li>
          ))}
        </ul>
        {b.changes.length ? null : <p>None with a date.</p>}
        {b.waiting.length ? <p><b>Announced, waiting for SEBI details ({b.waiting.length}):</b> {b.waiting.join("; ")}.</p> : null}
      </Part>
      {b.approved.length ? (
        <Part title={`Approved on the New Rules page (${b.approved.length})`}>
          <ul className="brief-rows">
            {b.approved.map((a) => <li key={a.key}><b>{a.title}</b>{a.notes.map((n) => <span key={n}>. {n}</span>)}. <Cite cited={a.cited} /></li>)}
          </ul>
        </Part>
      ) : null}
      <Part title={`Decisions needed (${b.decisions.length})`} hint="These change something above. Until you decide, we use the earlier date or the stricter limit.">
        <ul className="brief-rows">
          {b.decisions.map((d) => (
            <li key={d.number} className="brief-row">
              <span className="brief-date">Question {d.number}</span>
              <div>{d.question} <b>Until you decide:</b> {d.choice} <Cite cited={d.cited} /></div>
            </li>
          ))}
        </ul>
        {b.otherDecisions ? <p>{b.otherDecisions} more change nothing above. They are on the Compliance Calendar.</p> : null}
      </Part>
      <Part title={`Sources (${b.sources.length})`} hint={`Last checked on ${formatDate(LAST_CHECKED)}. The words we rely on are quoted on the Compliance Calendar, under each duty.`}>
        <ol className="brief-sources">
          {b.sources.map(({ n, source: s }) => (
            <li key={n} value={n}>
              <a href={s.link} target="_blank" rel="noreferrer" style={LINK}>{s.shortName.charAt(0).toUpperCase() + s.shortName.slice(1)}<span className="brief-screen"> (opens in a new tab)</span></a>
              {s.reference ? `, ${s.reference}` : ""}{s.issuedOn ? `, ${formatDate(s.issuedOn)}` : ""}
            </li>
          ))}
        </ol>
      </Part>
    </>
  );
}

/** `date` is given only by the tests. */
export function Brief({ date = null }: { date?: string | null }) {
  const dateId = useId();
  const now = useToday();
  const [picked, setPicked] = useState<string | null>(date);
  const answers = useAnswers();
  const done = useDone();
  const today = picked !== null && inRange(picked) ? picked : now;
  const brief = useMemo(() => (today ? buildBrief(ALL_ITEMS, answers, today, EXCHANGE_DAYS, done.keys) : null), [answers, today, done.keys]);

  const title = <>Compliance <span className="accent grad">Brief</span></>;
  if (!today || !brief) return <PageHead eyebrow={FIRM} title={title} sub="Reading today's date from your browser." />;

  const questions = questionsFor(FIRM_QUESTIONS, ALL_ITEMS, answers);
  const answered = questions.filter((q) => (answers[q.id] ?? "not-sure") !== "not-sure").length;
  const missing = missingText(countDocuments());
  return (
    <article className={letters(brief) > MANY ? "brief brief-many" : "brief"}>
      <PageHead
        eyebrow={FIRM}
        title={title}
        right={
          <div className="row wrap brief-screen" style={{ gap: 10, fontSize: 14 }}>
            <label htmlFor={dateId}>Today&apos;s date (India)</label>
            <input id={dateId} type="date" min={EARLIEST_DATE} max={LATEST_DATE} value={picked ?? today} onChange={(e) => setPicked(e.target.value)} style={inputStyle} />
            {picked !== null ? <button type="button" onClick={() => setPicked(null)} style={LINK}>Use the real date</button> : null}
            <button type="button" className="cta" onClick={() => window.print()}>Print or save as PDF</button>
          </div>
        }
      />
      <div className="brief-top">
        <p><b>Draft. Not legal advice. Needs compliance officer review before use.</b> </p>
        <p role="status">
          {picked !== null && !inRange(picked) ? `${RANGE_TEXT} ` : ""}
          As on <b>{formatDate(today)}</b>. Working days are Monday to Friday. {EXCHANGE_DAYS.label}, are used for step dates and named where they move a deadline.{" "}
        </p>
        <p>
          Firm questions answered: {answered} of {questions.length}. Some items may not apply.{brief.hidden ? ` Hidden by your answers: ${brief.hidden}.` : ""}{done.now.size ? ` Marked done, so left out: ${done.now.size}.` : ""}{" "}
          <Link href="/compliance-calendar/#firm-questions" className="brief-screen" style={LINK}>Answer them on the Compliance Calendar</Link>
        </p>
        {unknownDone(done) ? <p role="alert"><b>{unknownDone(done)}</b></p> : null}
        {missing ? <p>{missing}</p> : null}
        <p><b>Known but not obtained ({countNotObtained().all}):</b> {NOT_OBTAINED.map((d) => `${d.title}. ${d.reason}`).join(" ")} {NOT_CHECKED}</p>
      </div>
      <Body brief={brief} />
    </article>
  );
}
