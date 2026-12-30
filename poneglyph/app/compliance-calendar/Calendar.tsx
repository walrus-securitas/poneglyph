"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Hairline, MarkedCard, PageHead } from "@/components/ui";
import { answerTo, exemption, formatDate, questionsFor, warningsFor } from "@/lib/compliance-calendar/engine";
import { FIRM_QUESTIONS } from "@/lib/compliance-calendar/firm-questions";
import { countDocuments, missingText } from "@/lib/compliance-calendar/documents";
import { EXCHANGE_DAYS } from "@/lib/compliance-calendar/holidays";
import { TOPICS } from "@/lib/compliance-calendar/items";
import type { DatedEntry } from "@/lib/compliance-calendar/engine";
import { sayAmount } from "@/lib/compliance-calendar/prepare";
import { EARLIEST_DATE, LATEST_DATE, LIST_MONTHS, WINDOW_MONTHS } from "@/lib/compliance-calendar/settings";
import type { CalendarItem, Topic } from "@/lib/compliance-calendar/types";
import { buildView, type BigChange, type Row } from "@/lib/compliance-calendar/view";
import { wasApproved } from "@/lib/rule-watch/demo-data";
import { setAnswer, useAnswers } from "./answers";
import { Decisions } from "./Decisions";
import { FirstLook, rowId } from "./FirstLook";
import { Group } from "./Group";
import { Holidays } from "./Holidays";
import { DoneList, unknownDone, useDone } from "./done";
import { inputStyle } from "./inputStyle";
import { AllItems, inRange, ItemRow, RANGE_TEXT, StartRow } from "./ItemRow";
import { Sources } from "./Sources";
import { useToday } from "./today";

const LINK = { textDecoration: "underline" } as const;

function Section({ id, title, hint, children }: { id: string; title: string; hint?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="stack" style={{ gap: 12, marginBottom: 40 }}>
      <h2 id={id} className="display" style={{ fontSize: 25, scrollMarginTop: 70 }}>{title}</h2>
      {hint ? <p className="sub" style={{ fontSize: 14, maxWidth: "72ch" }}>{hint}</p> : null}
      {children}
    </section>
  );
}

function changeText(c: BigChange): string {
  if (c.daysLeft > 0) return `${sayAmount(c.daysLeft, "days")} left`;
  return c.daysLeft === 0 ? "Starts today" : "Now in force";
}

/** `topics` and `date` are given only by the tests. */
export function Calendar({ topics = TOPICS, date = null }: { topics?: readonly Topic[]; date?: string | null }) {
  const dateId = useId();
  const now = useToday();
  const [picked, setPicked] = useState<string | null>(date);
  const answers = useAnswers();
  const done = useDone();
  const today = picked !== null && inRange(picked) ? picked : now;
  const items = useMemo(() => topics.flatMap((t) => t.items), [topics]);
  const view = useMemo(() => (today ? buildView(items, answers, today, EXCHANGE_DAYS, done.keys) : null), [items, answers, today, done.keys]);

  /* the page is drawn after it has loaded, so the browser cannot jump to a part by itself */
  const ready = !!view;
  useEffect(() => {
    const part = decodeURIComponent(window.location.hash.slice(1));
    if (ready && part) document.getElementById(part)?.scrollIntoView();
  }, [ready, done.ready]);

  const title = <>Compliance <span className="accent grad">Calendar</span></>;
  const eyebrow = "Sample firm (made up)";
  if (!today || !view) {
    return <PageHead eyebrow={eyebrow} title={title} sub="Reading today's date from your browser." />;
  }

  const rows = (list: Row[], showKind: boolean) =>
    list.map((r) =>
      r.kind === "Rule starts" ? (
        <StartRow key={r.key} change={r.change} today={today} answers={answers} />
      ) : (
        <ItemRow
          key={r.key}
          id={showKind && r.kind === "Deadline" ? rowId(r.key) : undefined}
          item={r.kind === "Deadline" ? r.entry.item : r.item}
          entry={r.entry}
          prepare={r.kind === "Prepare" ? r.steps : null}
          showSteps={showKind}
          kind={showKind ? r.kind : null}
          today={today}
          answers={answers}
        />
      )
    );
  const dated = (list: DatedEntry[], named = false) =>
    list.map((e) => <ItemRow key={e.key} id={named ? rowId(e.key) : undefined} item={e.item} entry={e} today={today} answers={answers} />);
  const undated = (list: CalendarItem[]) =>
    list.map((i) => <ItemRow key={i.id} item={i} today={today} answers={answers} />);
  /* long lists are split into closed groups, one for each topic */
  const byTopic = (list: CalendarItem[]) =>
    topics.map((t) => ({ ...t, items: list.filter((i) => t.items.includes(i)) }))
      .filter((t) => t.items.length)
      .map((t) => <Group key={t.title} title={t.title} count={t.items.length}>{undated(t.items)}</Group>);
  const cards = (list: BigChange[]) => (
    <div className="grid cols-2" style={{ gap: 24, alignItems: "start" }}>
      {list.map((c) => (
        <MarkedCard key={c.date}>
          <div className="stack" style={{ gap: 8 }}>
            <span className="stat-number">{changeText(c)}</span>
            <h3 style={{ fontSize: 16 }}>{formatDate(c.date)}: {c.title}</h3>
            {c.items.length ? (
              <Group title={c.daysLeft > 0 ? "Rules that start this day" : "Rules that started this day"} count={c.items.length}>{undated(c.items)}</Group>
            ) : (
              <p className="small dim60">Hidden, because you said it does not apply to you.</p>
            )}
          </div>
        </MarkedCard>
      ))}
    </div>
  );
  const { counts } = view;
  const approved = items.filter((i) => wasApproved(i) && !view.hidden.includes(i));
  const rest = counts.dated + counts.noExactDate + counts.waiting + counts.replaced;
  /* the headings, and the links to them at the top */
  const parts = {
    ...(approved.length ? { approved: `Approved on the New Rules page (${approved.length})` } : {}),
    overdue: `Overdue unless done (${view.overdue.length + view.overdueOlder.length})`,
    window: `Next ${WINDOW_MONTHS} months (${view.windowRows.length})`,
    decisions: `Decisions needed (${view.decisions.length + view.decisionsLater.length})`,
    events: `If this happens (${counts.events})`,
    all: `All duties (${rest})`,
    done: `Marked done${done.ready ? ` (${done.now.size})` : ""}`,
  };
  const missing = missingText(countDocuments());
  const questions = questionsFor(FIRM_QUESTIONS, items, answers);
  const answered = questions.filter((q) => (answers[q.id] ?? "not-sure") !== "not-sure").length;
  const questionsLink = (
    <a href="#firm-questions" style={LINK}>
      Answer the firm questions ({answered} of {questions.length} answered)
    </a>
  );

  return (
    <AllItems value={items}>
      <PageHead
        eyebrow={eyebrow}
        title={title}
        right={
          <div className="row wrap" style={{ gap: 10, fontSize: 14 }}>
            <label htmlFor={dateId}>Today&apos;s date (India)</label>
            <input
              id={dateId}
              type="date"
              min={EARLIEST_DATE}
              max={LATEST_DATE}
              value={picked ?? today}
              onChange={(e) => setPicked(e.target.value)}
              style={inputStyle}
            />
            {picked !== null ? (
              <button type="button" onClick={() => setPicked(null)} style={{ textDecoration: "underline" }}>
                Use the real date
              </button>
            ) : null}
          </div>
        }
      />
      <p style={{ margin: "-14px 0 18px", fontSize: 14 }}><b>Draft. Not legal advice. Needs compliance officer review before use.</b></p>
      <FirstLook view={view} today={today} />
      <div className="stack" style={{ gap: 4, margin: "0 0 32px", fontSize: 14, lineHeight: 1.55 }}>
        <p role="status">
          {picked !== null && !inRange(picked) ? `${RANGE_TEXT} Still showing ${formatDate(today)}. ` : ""}
          {view.deadlineCount} {view.deadlineCount === 1 ? "deadline" : "deadlines"} in the next {WINDOW_MONTHS} months
          {view.conditionalCount ? `, ${view.conditionalCount} of them only if there is something to report` : ""}.
        </p>
        {missing ? <p><b>{missing}</b> <a href="#sources" style={LINK}>See Sources</a></p> : null}
        {unknownDone(done) ? <p role="alert"><b>{unknownDone(done)}</b></p> : null}
        <p><Link href="/compliance-brief/" style={LINK}>Print the Compliance Brief</Link>: the same dates on one or two pages.</p>
        {counts.total ? null : <p><b>You said that you run neither a PMS nor an AIF, so no duty is shown.</b></p>}
        <p>Some items may not apply to you. {questionsLink}.{counts.hidden ? ` Hidden by your answers: ${counts.hidden}.` : ""}</p>
        <nav aria-label="On this page">
          <ul className="row wrap" style={{ gap: "6px 18px", listStyle: "none", marginTop: 6 }}>
            {Object.entries(parts).map(([id, name]) => <li key={id}><a href={`#${id}`} style={{ ...LINK, fontWeight: 600 }}>{name}</a></li>)}
          </ul>
        </nav>
      </div>

      {approved.length ? (
        <Section id="approved" title={parts.approved!} hint="Drafted by AI from a new document, and approved by the officer. Each one is also in its own list below.">
          {undated(approved)}
        </Section>
      ) : null}

      <Section
        id="overdue"
        title={parts.overdue}
        hint="These dates have gone by. This page only knows what you marked done, so check each one. Each duty shows its last date only."
      >
        {view.overdue.length ? dated(view.overdue, true) : <p style={{ fontSize: 14 }}>Nothing was due in the last {WINDOW_MONTHS} months.</p>}
        {view.overdueOlder.length ? <Group title="Due longer ago" count={view.overdueOlder.length}>{dated(view.overdueOlder, true)}</Group> : null}
      </Section>

      <Section
        id="window"
        title={parts.window}
        hint={`Up to and including ${formatDate(view.windowEnd)}. "Prepare" means a step for a later deadline that should start in these months. Dates for steps, and the people named for them, are our suggestion.`}
      >
        {view.windowRows.length ? rows(view.windowRows, true) : <p style={{ fontSize: 14 }}>Nothing in this period.</p>}
      </Section>

      <Section
        id="decisions"
        title={parts.decisions}
        hint="SEBI's words can be read in more than one way here. Until you decide, this page uses the earlier date or the stricter limit. The ones that change something above come first."
      >
        <Decisions now={view.decisions} later={view.decisionsLater} today={today} />
      </Section>

      <details className="panel" style={{ marginBottom: 40 }}>
        <summary style={{ padding: "12px 18px", fontSize: 14, fontWeight: 600 }}>About this page</summary>
        <ul className="stack" style={{ gap: 8, padding: "0 18px 18px 36px", fontSize: 14, lineHeight: 1.6 }}>
          <li>Dates and answers are not saved. They are lost when you close or reload this page.</li>
          <li>Only &ldquo;Mark as done&rdquo; is saved, by the helper on your own computer. A duty that repeats comes back for its next period.</li>
          <li>
            For &ldquo;working days&rdquo; we count Monday to Friday, because that gives the earlier date. Where the {EXCHANGE_DAYS.label.charAt(0).toLowerCase() + EXCHANGE_DAYS.label.slice(1)}, would move a date, both dates are shown. Suggested dates for steps never fall on one of these holidays.
          </li>
          <li>The firm is made up.</li>
        </ul>
        <div style={{ padding: "0 18px 18px" }}><Holidays /></div>
      </details>

      <Section
        id="events"
        title={parts.events}
        hint="These duties start when something happens. Open one and enter the date it happened to see the deadline. Where SEBI gives no number of days, act at once."
      >
        {byTopic(view.events)}
      </Section>

      <Section
        id="all"
        title={parts.all}
        hint={`${counts.total} duties in all: ${counts.dated} with a date, ${counts.noExactDate} with no exact date, ${counts.waiting} waiting for SEBI and ${counts.replaced} replaced by a newer rule are here. ${counts.events} are under "If this happens". ${counts.hidden} are hidden by your answers.`}
      >
        <Group title="With a date, month by month" count={counts.dated}>
          {view.months.map((m) => (
            <Group key={m.label} title={m.label} count={m.rows.length}>{rows(m.rows, false)}</Group>
          ))}
          {view.later.length ? <Group title={`After the next ${LIST_MONTHS} months`} count={view.later.length}>{dated(view.later)}</Group> : null}
        </Group>
        <Group title="No exact date" count={counts.noExactDate}>
          <p className="small">These have no filing date, or SEBI has not given a clear one.</p>
          {byTopic(view.noExactDate)}
        </Group>
        {counts.waiting ? (
          <Group title="Waiting for SEBI" count={counts.waiting}>
            <p className="small">SEBI has announced these but not given the details. There is nothing to file yet.</p>
            {view.waiting.map((w) => <ItemRow key={w.item.id} item={w.item} entry={w.entry} today={today} answers={answers} />)}
          </Group>
        ) : null}
        {counts.replaced ? (
          <Group title="Replaced rules" count={counts.replaced}>
            <p className="small">A newer rule has taken the place of each of these. The old one still counts for anything that happened before it ended.</p>
            {undated(view.replaced)}
          </Group>
        ) : null}
        <Group title="The same duties, by the day their rule starts" count={view.bigChanges.reduce((n, c) => n + c.items.length, 0)}>
          {cards(view.bigChanges)}
        </Group>
      </Section>

      <Section id="done" title={parts.done} hint="With name, day and proof. These no longer ask for action above or in the brief. Nothing is deleted: an undo is added to the history.">
        <DoneList />
      </Section>

      <Hairline />

      <details id="firm-questions" className="panel" open style={{ marginTop: 32, scrollMarginTop: 70 }}>
        <summary className="row between" style={{ padding: "18px 24px" }}>
          <h2 className="display" style={{ fontSize: 25 }}>About your firm</h2>
          <span className="small" style={{ textDecoration: "underline" }}>Open or close</span>
        </summary>
        <div className="stack" style={{ gap: 22, padding: "0 24px 24px", fontSize: 14, lineHeight: 1.6 }}>
          <p>Not sure keeps the item on the page.</p>
          {questions.map((q) => (
            <fieldset key={q.id} style={{ border: "none", minWidth: 0 }}>
              <legend style={{ fontWeight: 600 }}>{q.question}</legend>
              <p className="dim60" style={{ marginBottom: 6 }}>{q.help}</p>
              <div className="row wrap" style={{ gap: "8px 20px" }}>
                {q.options.map((o) => (
                  <label key={o.value} className="row" style={{ gap: 7 }}>
                    <input
                      type="radio"
                      name={q.id}
                      checked={answerTo(q.id, answers) === o.value}
                      onChange={() => setAnswer(q.id, o.value)}
                      style={{ accentColor: "var(--ink)" }}
                    />
                    {o.label}
                  </label>
                ))}
              </div>
              {items.filter((i) => i.maybeExempt?.question === q.id && exemption(i, answers)).map((i) => (
                <p key={i.id} style={{ marginTop: 8 }}><b>{i.title}:</b> {i.maybeExempt!.label}. It stays on the page.</p>
              ))}
              {warningsFor(items, q.id, answers).map((w) => <p key={w} style={{ marginTop: 8 }}><b>Warning:</b> {w}</p>)}
            </fieldset>
          ))}
          <div role="status">
            {view.hidden.length ? (
              <>
                <p><b>Hidden by your answers ({view.hidden.length}):</b></p>
                <ul style={{ paddingLeft: 20 }}>{view.hidden.map((i) => <li key={i.id}>{i.title}</li>)}</ul>
              </>
            ) : (
              <p>Nothing is hidden.</p>
            )}
          </div>
        </div>
      </details>

      <div style={{ marginTop: 40 }}>
        <Section id="sources" title="Sources" hint="What we found, what we read and what is missing. The numbers are counted from the lists below.">
          <Sources />
        </Section>
      </div>
    </AllItems>
  );
}
