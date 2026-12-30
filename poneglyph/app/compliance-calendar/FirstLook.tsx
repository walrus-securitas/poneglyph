"use client";

/* The top of the calendar. It answers three questions: what is late, what is
   next, and what to do now. Everything comes from the same view as the lists. */
import type { ReactNode } from "react";
import { formatDate, weekday, type DatedEntry } from "@/lib/compliance-calendar/engine";
import { EXCHANGE_DAYS } from "@/lib/compliance-calendar/holidays";
import { planSteps } from "@/lib/compliance-calendar/plan";
import type { ISODate } from "@/lib/compliance-calendar/types";
import { markedTitle } from "@/lib/rule-watch/demo-data";
import { aimFor, coversText, rowLabel, whenText, type CalendarView } from "@/lib/compliance-calendar/view";

/** So many overdue duties are named. The rest is a number. */
const NAMED = 2;

export const rowId = (key: string) => `row-${key}`;

/** Opens the duty in its list and goes there. */
function show(key: string) {
  const row = document.getElementById(rowId(key));
  if (!(row instanceof HTMLDetailsElement)) return;
  row.open = true;
  row.scrollIntoView({ block: "start" });
  row.querySelector("summary")?.focus({ preventScroll: true });
}

function Card({ title, big = null, children }: { title: string; big?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="panel pad stack" style={{ gap: 10 }}>
      <div className="look-head"><h2 style={{ fontSize: 15, fontWeight: 600 }} className="dim60">{title}</h2>{big}</div>
      {children}
    </section>
  );
}

const OpenDuty = ({ e, children }: { e: DatedEntry; children: ReactNode }) => (
  <button type="button" onClick={() => show(e.key)} style={{ textAlign: "left", textDecoration: "underline", fontWeight: 600, fontSize: 15 }}>{children}</button>
);

/** Which month or year it is for, because the same duty can be late and next. */
const forText = (e: DatedEntry) => (coversText(e) ? `${coversText(e)}. ` : "");

/** The first step that is still ahead, or the first step of something late. */
function stepOf(e: DatedEntry, today: ISODate) {
  if (e.due < today) return { step: e.item.steps[0], by: "Now" };
  const plan = planSteps(e.item, { deadline: aimFor(e) }, today, EXCHANGE_DAYS);
  const step = e.item.steps.find((s) => plan.has(s.id)) ?? e.item.steps[0];
  const p = step && plan.get(step.id);
  return { step, by: !p || p.passed ? "Now" : `${p.when} ${formatDate(p.date)}` };
}

export function FirstLook({ view, today }: { view: CalendarView; today: ISODate }) {
  const late = [...view.overdue, ...view.overdueOlder];
  const next = view.nextDeadline;
  const todo = [...late.slice(0, NAMED), ...(next ? [next] : [])].map((e) => ({ e, ...stepOf(e, today) })).filter((t) => t.step);
  return (
    <div className="grid first-look" style={{ gap: 16, marginBottom: 24 }}>
      <Card title="Overdue" big={<p className="stat-number" style={late.length ? { color: "var(--orange-deep)" } : undefined}>{late.length}</p>}>
        {late.length ? null : <p style={{ fontSize: 14 }}>Nothing is late.</p>}
        {late.slice(0, NAMED).map((e) => (
          <div key={e.key}><OpenDuty e={e}>{markedTitle(e.item)}</OpenDuty><p className="small">{forText(e)}Was due {formatDate(e.due)}{rowLabel(e.item, e) ? `. ${rowLabel(e.item, e)}` : ""}</p></div>
        ))}
        {late.length > NAMED ? <a href="#overdue" className="small" style={{ textDecoration: "underline" }}>and {late.length - NAMED} more</a> : null}
      </Card>
      <Card title="Next" big={next ? <p className="stat-number">{whenText(today, next.due)}</p> : null}>
        {next ? (
          <div><OpenDuty e={next}>{markedTitle(next.item)}</OpenDuty><p className="small">{forText(next)}Due {weekday(next.due)} {formatDate(next.due)}</p></div>
        ) : <p style={{ fontSize: 14 }}>No date in the next year.</p>}
      </Card>
      <Card title="Do this now">
        <ol className="stack" style={{ gap: 10, paddingLeft: 20, fontSize: 14, lineHeight: 1.5 }}>
          {todo.map(({ e, step, by }) => (
            <li key={e.key}><b>{by}:</b> {step.action}. <span className="small dim60">For: {markedTitle(e.item)}. {step.suggestedRole}.</span></li>
          ))}
        </ol>
        {todo.length ? <p className="small">Open a duty to see every step, where to file and the source.</p> : <p style={{ fontSize: 14 }}>Nothing.</p>}
      </Card>
    </div>
  );
}
