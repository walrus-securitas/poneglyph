"use client";

import { useId, useState } from "react";
import { PageHead } from "@/components/ui";
import { formatDate } from "@/lib/compliance-calendar/engine";
import { changedBy, counted, countNotObtained, DOC_GROUPS, DOCUMENTS, dutiesOf, NOT_CHECKED, NOT_OBTAINED, totals, type DocRecord } from "@/lib/compliance-calendar/documents";
import { DEMO_DATA } from "@/lib/rule-watch/demo-data";
import { DocCounts, MissingList } from "@/app/compliance-calendar/Sources";

const LINK = { textDecoration: "underline" } as const;
const FIELD = { padding: "8px 10px", border: "1.5px solid var(--ink-20)", borderRadius: 8, background: "transparent", color: "inherit", font: "inherit", minWidth: 0 } as const;
const READ_TEXT: Record<DocRecord["read"], string> = {
  "In full": "Read in full",
  Compared: "Compared with what replaced it",
  "In part": "Read in part",
  "Not yet read": "Not yet read",
  "Could not open": "Could not open",
};
/* several documents share a title, so a link gives the date too */
const nameOf = (d: DocRecord) => (d.date ? `${d.title}, ${formatDate(d.date)}` : d.title);
const find = (id: string) => DOCUMENTS.find((d) => d.id === id)!;
const WILL = { Replaces: "Will replace", Changes: "Will change" } as const;
const WAS = { Replaces: "Replaced by", Changes: "Changed by" } as const;
const WILL_BE = { Replaces: "Will be replaced by", Changes: "Will be changed by" } as const;

/** Everything about one document. The links to other documents and to duties
    are looked up, so they cannot go out of date on their own. */
function Entry({ d }: { d: DocRecord }) {
  const duties = dutiesOf(d);
  const later = (x: DocRecord) => x.status === "Starts later";
  const links = [
    ...(d.changes ?? []).map((c) => ({ key: `${c.does} ${c.doc}`, text: `${later(d) ? WILL[c.does] : c.does}: ${nameOf(find(c.doc))} (${c.where})` })),
    ...changedBy(d.id).map((c) => ({ key: `by ${c.by.id}`, text: `${later(c.by) ? WILL_BE[c.does] : WAS[c.does]}: ${nameOf(c.by)} (${c.where})` })),
  ];
  return (
    <li id={d.demo ? d.id : undefined} className="panel" style={{ padding: "12px 18px", fontSize: 14, lineHeight: 1.6, overflowWrap: "anywhere", scrollMarginTop: 70 }}>
      {d.demo ? <p><span className="chip" data-tone="at-risk">{DEMO_DATA}</span> Approved in this demo. Not in the totals.</p> : null}
      <a href={d.link} target="_blank" rel="noreferrer" style={LINK}>{d.title} (opens in a new tab)</a>
      <p className="small">
        {d.number ?? "No number"}. {d.date ? formatDate(d.date) : "No exact date"}. <b>{d.status}.</b> <b>{READ_TEXT[d.read]}.</b>{" "}
        {d.verdict && d.verdict !== "Could not open" ? `${d.verdict}.` : ""}
        {d.copy ? <> <a href={d.copy} target="_blank" rel="noreferrer" style={LINK}>The unofficial copy we read (opens in a new tab)</a>.</> : null}
      </p>
      {links.length ? <ul className="small" style={{ paddingLeft: 18 }}>{links.map((l) => <li key={l.key}>{l.text}</li>)}</ul> : null}
      {d.left ? <p className="small"><b>Does any part still apply?</b> {d.left}</p> : null}
      {d.reason || d.note ? <p className="small dim60">{[d.reason, d.note].filter(Boolean).join(" ")}</p> : null}
      {duties.length ? (
        <details>
          <summary className="small" style={{ ...LINK, padding: "4px 0" }}>Linked duties ({duties.length})</summary>
          <ul className="small" style={{ paddingLeft: 18 }}>{duties.map((i) => <li key={i.id}>{i.title}</li>)}</ul>
        </details>
      ) : null}
    </li>
  );
}

function Tally({ title, rows }: { title: string; rows: { label: string; count: number }[] }) {
  return (
    <div>
      <h3 style={{ fontSize: 15, marginBottom: 4 }}>{title}</h3>
      <ul style={{ listStyle: "none", fontSize: 14, lineHeight: 1.6 }}>
        {rows.map((r) => <li key={r.label} className="row between" style={{ gap: 12 }}><span>{r.label}</span> <b>{r.count}</b></li>)}
      </ul>
    </div>
  );
}

/** Documents we know of but could not get, beside what we did read. */
function NotObtained() {
  const n = countNotObtained();
  return (
    <div className="panel" style={{ padding: "14px 18px", fontSize: 14, lineHeight: 1.6 }}>
      <h3 style={{ fontSize: 15, marginBottom: 4 }}>Known but not obtained ({n.all})</h3>
      <ul className="stack" style={{ gap: 6, paddingLeft: 20 }}>
        {NOT_OBTAINED.map((d) => <li key={d.title}><b>{d.title}.</b> {d.reason} {d.note}</li>)}
      </ul>
      <p style={{ marginTop: 6 }}>{n.notInList ? `${n.notInList} of them are not among the ${counted(DOCUMENTS).length} documents found. ` : ""}<b>{NOT_CHECKED}</b></p>
    </div>
  );
}

export function DocumentsCovered() {
  const wordId = useId();
  const statusId = useId();
  const [word, setWord] = useState("");
  const [status, setStatus] = useState("");
  const t = totals();
  const wanted = word.trim().toLowerCase();
  const filtering = Boolean(wanted || status);
  const demo = DOCUMENTS.length - counted(DOCUMENTS).length;
  const shown = DOCUMENTS.filter((d) =>
    (!status || d.status === status) &&
    (!wanted || [d.title, d.number, d.note, d.reason, ...dutiesOf(d).map((i) => i.title)].join(" ").toLowerCase().includes(wanted))
  );
  return (
    <>
      <PageHead eyebrow="Sample firm (made up)" title={<>Documents <span className="accent grad">Covered</span></>} />
      <div className="stack" style={{ gap: 4, margin: "-14px 0 28px", fontSize: 14, lineHeight: 1.55 }}>
        <p><b>Draft. Not legal advice. Needs compliance officer review before use.</b></p>
        <p>What was found, what was read, what replaces what, and which duties in the <a href="/compliance-calendar/" style={LINK}>Compliance Calendar</a> rest on each document. All totals are counted from this list.</p>
      </div>

      <section aria-labelledby="totals" className="stack" style={{ gap: 14, marginBottom: 36 }}>
        <h2 id="totals" className="display" style={{ fontSize: 25 }}>Totals</h2>
        <DocCounts />
        <NotObtained />
        <div className="grid cols-3" style={{ gap: 24, alignItems: "start" }}>
          <Tally title="How far read" rows={t.read.map((r) => ({ ...r, label: READ_TEXT[r.label] }))} />
          <Tally title="Status" rows={t.status} />
          <Tally title="Kind" rows={t.groups} />
        </div>
      </section>

      <section aria-labelledby="missing" className="stack" style={{ gap: 12, marginBottom: 36 }}>
        <h2 id="missing" className="display" style={{ fontSize: 25 }}>What is missing</h2>
        <MissingList />
      </section>

      <section aria-labelledby="list" className="stack" style={{ gap: 12 }}>
        <h2 id="list" className="display" style={{ fontSize: 25 }}>The documents</h2>
        <div className="row wrap" style={{ gap: "10px 24px", fontSize: 14 }}>
          <span className="row wrap" style={{ gap: 8 }}>
            <label htmlFor={wordId}>Find a word</label>
            <input id={wordId} type="search" value={word} onChange={(e) => setWord(e.target.value)} style={FIELD} />
          </span>
          <span className="row wrap" style={{ gap: 8 }}>
            <label htmlFor={statusId}>Status</label>
            <select id={statusId} value={status} onChange={(e) => setStatus(e.target.value)} style={FIELD}>
              <option value="">All</option>
              {t.status.map((s) => <option key={s.label} value={s.label}>{s.label}</option>)}
            </select>
          </span>
        </div>
        <p role="status" className="small">{filtering ? `${counted(shown).length} of ${t.all} documents match.` : `Showing all ${t.all} documents. Open a group to see them.`}{demo ? ` ${demo} more marked "${DEMO_DATA}".` : ""}</p>
        {Object.entries(DOC_GROUPS).map(([n, title]) => {
          const rows = shown.filter((d) => d.group === Number(n)).sort((a, b) => Number(!!b.demo) - Number(!!a.demo));
          const open = filtering || rows.some((d) => d.demo);
          return rows.length ? (
            <details key={`${n} ${filtering}`} open={open}>
              <summary style={{ padding: "10px 2px", borderBottom: "1.5px solid var(--ink-10)", fontWeight: 600, fontSize: 15 }}>{title} ({counted(rows).length}{rows.some((d) => d.demo) ? ` and ${DEMO_DATA.toLowerCase()}` : ""})</summary>
              <ul className="stack" style={{ gap: 8, listStyle: "none", padding: "12px 0" }}>{rows.map((d) => <Entry key={d.id} d={d} />)}</ul>
            </details>
          ) : null;
        })}
      </section>
    </>
  );
}
