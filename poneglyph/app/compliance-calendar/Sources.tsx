"use client";

import { formatDate } from "@/lib/compliance-calendar/engine";
import { countDocuments, DOCUMENTS, GAPS } from "@/lib/compliance-calendar/documents";
import { countMarks } from "@/lib/compliance-calendar/paragraphs";
import { LAST_CHECKED } from "@/lib/compliance-calendar/sources";

const list = { gap: 6, paddingLeft: 20, fontSize: 14, lineHeight: 1.6, overflowWrap: "anywhere" } as const;

/** What we found and what we read. Every number is counted. */
export function DocCounts() {
  const docs = countDocuments();
  const paras = countMarks();
  return (
    <ul className="stack" style={list}>
      <li><b>{docs.found}</b> documents found. <b>{docs.mustRead}</b> of them are in force, start later, or need a decision.</li>
      <li>Of those {docs.mustRead}: <b>{docs.full}</b> read in full, <b>{docs.part}</b> read in part, <b>{docs.unread}</b> not yet read, <b>{docs.couldNotOpen}</b> could not be opened.</li>
      <li>
        <b>{paras.total}</b> paragraphs in {paras.documents} documents were marked one by one: {paras.byMark["Duty with deadline"]} with a
        deadline, {paras.byMark["Event-based duty"]} that start with an event, {paras.byMark["Duty without deadline"]} duties with no
        deadline, {paras.byMark["Needs officer decision"]} for an officer to decide, and {paras.byMark["Not a duty"]} that are not a duty
        for a PMS firm.
      </li>
      <li>This list was last checked on {formatDate(LAST_CHECKED)}. A document marked &quot;In force&quot; means we found nothing later that replaces it.</li>
    </ul>
  );
}

export function MissingList() {
  return (
    <ul className="stack" style={list}>
      {DOCUMENTS.filter((d) => d.read === "Could not open").map((d) => <li key={d.id}><b>{d.title}.</b> Could not open. {d.reason}</li>)}
      {DOCUMENTS.filter((d) => d.pending).map((d) => <li key={d.id}><b>{d.title}.</b> Not in the calendar yet: {d.pending}</li>)}
      {GAPS.map((g) => <li key={g.about}><b>{g.about}.</b> {g.note}</li>)}
    </ul>
  );
}

export function Sources() {
  return (
    <>
      <DocCounts />
      <p style={{ fontSize: 14 }}><a href="/documents-covered/" style={{ textDecoration: "underline", fontWeight: 600 }}>See every document, what was read and what is missing</a></p>
    </>
  );
}
