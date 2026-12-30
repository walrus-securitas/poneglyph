"use client";

import { useState, type ReactNode } from "react";
import { OPEN_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import { SOURCES } from "@/lib/compliance-calendar/sources";
import type { SourceRef } from "@/lib/compliance-calendar/types";
import type { RuleResult, Verdict } from "@/lib/rule-lab/types";
import { OpenWord } from "../compliance-calendar/ItemRow";

export const TEXT = { fontSize: 14, lineHeight: 1.6 } as const;
export const LINK = { textDecoration: "underline" } as const;
export const LIST = { gap: 6, paddingLeft: 20, ...TEXT, overflowWrap: "anywhere" } as const;

const TONE: Record<Verdict, string> = {
  Breach: "gap",
  "Needs officer decision": "at-risk",
  "Cannot decide (information missing)": "live",
  "No breach found in these checks": "met",
};

/** The result in words. The colour only repeats it. */
export function Result({ verdict, word }: { verdict: Verdict | null; word?: string }) {
  return (
    <span className="chip" data-tone={verdict ? TONE[verdict] : "pending"} style={{ whiteSpace: "normal", ...(verdict ? {} : { color: "var(--ink-60)" }) }}>
      {word ?? verdict ?? "No such rule"}
    </span>
  );
}

export function Section({ id, title, hint, children }: { id: string; title: string; hint?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="stack" style={{ gap: 12, marginBottom: 48 }}>
      <h2 id={id} className="display" style={{ fontSize: 25, scrollMarginTop: 70 }}>{title}</h2>
      {hint ? <p className="sub" style={{ fontSize: 14, maxWidth: "72ch" }}>{hint}</p> : null}
      {children}
    </section>
  );
}

/** A row that opens. */
export function OpenRow({ head, side, children, nested = false }: { head: ReactNode; side?: ReactNode; children: ReactNode; nested?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="panel" open={open} onToggle={(e) => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open); }}>
      <summary className="row wrap" style={{ padding: nested ? "10px 14px" : "12px 18px", gap: "6px 18px" }}>
        <span className="stack" style={{ gap: 4, flex: "1 1 260px", minWidth: 0 }}>{head}</span>
        <span className="row wrap" style={{ gap: 8 }}>{side}<OpenWord open={open} /></span>
      </summary>
      {open ? <div className="stack" style={{ gap: 14, padding: nested ? "4px 14px 16px" : "4px 18px 18px", ...TEXT }}>{children}</div> : null}
    </details>
  );
}

export function SourceLines({ sources }: { sources: readonly SourceRef[] }) {
  return (
    <ul className="stack" style={{ ...LIST, gap: 4, fontSize: 13 }}>
      {sources.map((s) => (
        <li key={s.doc + s.paragraph + (s.quote ?? "")}>
          <a href={SOURCES[s.doc].link} target="_blank" rel="noreferrer" style={LINK}>{SOURCES[s.doc].shortName} (opens in a new tab)</a>, {s.paragraph}
          {s.quote ? <>: &ldquo;{s.quote}&rdquo;</> : null}
        </li>
      ))}
    </ul>
  );
}

/** An open question, with what we do until the officer decides. */
export function Question({ number }: { number: number }) {
  const q = OPEN_QUESTIONS.find((x) => x.number === number);
  if (!q) return null;
  return (
    <div className="stack" style={{ gap: 4 }}>
      <p><b>Question {q.number} for the officer:</b> {q.question}</p>
      <p><b>Until you decide:</b> {q.choice} {q.why}</p>
    </div>
  );
}

/** One rule: its result, why, the numbers used and the source. */
export function RuleLines({ r, showFix = true }: { r: RuleResult; showFix?: boolean }) {
  return (
    <div className="stack" style={{ gap: 8, borderTop: "1.5px solid var(--ink-10)", paddingTop: 10 }}>
      <div className="row wrap" style={{ gap: "4px 10px" }}>
        <b>{r.rule.name}</b>
        <Result verdict={r.verdict} word={r.exempt && r.verdict === "No breach found in these checks" ? "Does not apply here" : undefined} />
      </div>
      <p>{r.rule.says}{r.why !== r.rule.says ? <> <span className="dim60">{r.why}</span></> : null}</p>
      {r.numbers.length ? (
        <dl className="stack" style={{ gap: 2 }}>
          {r.numbers.map((n) => (
            <div key={n.label} className="row wrap" style={{ gap: "0 8px", alignItems: "baseline" }}>
              <dt className="dim60">{n.label}:</dt><dd><b>{n.text}</b></dd>
            </div>
          ))}
        </dl>
      ) : null}
      {showFix && r.verdict === "Breach" ? <p><b>To put it right:</b> {r.rule.fix}</p> : null}
      {r.question !== null ? <Question number={r.question} /> : null}
      <SourceLines sources={r.sources} />
    </div>
  );
}
