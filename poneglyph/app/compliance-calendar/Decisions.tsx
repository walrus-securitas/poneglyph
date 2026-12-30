"use client";

import { useState } from "react";
import { formatDate } from "@/lib/compliance-calendar/engine";
import { ANSWERED_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import { SOURCES } from "@/lib/compliance-calendar/sources";
import type { ISODate, SourceRef } from "@/lib/compliance-calendar/types";
import type { Decision } from "@/lib/compliance-calendar/view";
import { Group } from "./Group";
import { OpenWord } from "./ItemRow";

const TEXT = { fontSize: 14, lineHeight: 1.6 } as const;

const LinkTo = ({ s }: { s: SourceRef }) => (
  <>
    <a href={SOURCES[s.doc].link} target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>
      {SOURCES[s.doc].shortName} (opens in a new tab)
    </a>
    , {s.paragraph}
  </>
);

/** One unclear rule: what we do now, and on opening it why, and what it changes. */
function DecisionRow({ d, today }: { d: Decision; today: ISODate }) {
  const [open, setOpen] = useState(false);
  const { question: q, items } = d;
  return (
    <details className="panel" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="row wrap" style={{ padding: "12px 18px", gap: "6px 18px" }}>
        <span className="stack" style={{ gap: 4, flex: "1 1 260px", minWidth: 0 }}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>{q.question}</span>
          <span className="small"><b>Until you decide:</b> {q.choice}</span>
          {d.date ? <span className="small"><b>{d.date < today ? "May be overdue since" : "Next date it affects"}:</b> {formatDate(d.date)}</span> : null}
        </span>
        <span className="row wrap" style={{ gap: 8 }}>
          <span className="chip" data-tone="at-risk" style={{ whiteSpace: "normal" }}>Needs officer decision</span>
          <OpenWord open={open} />
        </span>
      </summary>
      {open ? (
        <div className="stack" style={{ gap: 8, padding: "4px 18px 18px", ...TEXT }}>
          <p><b>Why this choice:</b> {q.why}</p>
          <p><b>Duties it changes ({items.length}):</b> {items.map((i) => i.title).join("; ")}.</p>
          <p style={{ overflowWrap: "anywhere" }}>
            <b>Source:</b>{" "}
            {q.sources.map((s, n) => (
              <span key={s.doc + s.paragraph + (s.quote ?? "")}>
                {n ? "; " : ""}
                <LinkTo s={s} />
              </span>
            ))}
            .
          </p>
        </div>
      ) : null}
    </details>
  );
}

export function Decisions({ now, later, today }: { now: Decision[]; later: Decision[]; today: ISODate }) {
  return (
    <>
      {now.map((d) => <DecisionRow key={d.question.number} d={d} today={today} />)}
      {later.length ? (
        <Group title="Other decisions" count={later.length}>
          {later.map((d) => <DecisionRow key={d.question.number} d={d} today={today} />)}
        </Group>
      ) : null}
      <Group title="Answered from official sources" count={ANSWERED_QUESTIONS.length}>
        <p style={TEXT}>These were open questions. A source answers them. Check our reading.</p>
        {ANSWERED_QUESTIONS.map((q) => (
          <div key={q.number} className="panel pad stack" style={{ gap: 6, ...TEXT }}>
            <b>{q.question}</b>
            <p>{q.answer}</p>
            {q.sources.map((s) => <p key={s.doc + s.paragraph + (s.quote ?? "")} className="small" style={{ overflowWrap: "anywhere" }}><LinkTo s={s} />: &ldquo;{s.quote}&rdquo;</p>)}
          </div>
        ))}
      </Group>
    </>
  );
}
