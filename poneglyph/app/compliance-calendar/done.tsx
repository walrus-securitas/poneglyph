"use client";

/* Marking a duty done. The records are kept by the local helper, on this
   computer only. The built website has no helper, so it shows none of this. */
import { useId, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { call, HELPER } from "@/app/new-rules/helper";
import { doneNow, historyOf, type DoneRecord, type DoneRequest } from "@/lib/compliance-calendar/done";
import { dateInIndia, formatDate } from "@/lib/compliance-calendar/engine";
import { Group } from "./Group";
import { inputStyle } from "./inputStyle";

type Done = { records: readonly DoneRecord[]; now: ReadonlyMap<string, DoneRecord>; keys: ReadonlySet<string>; error: string | null; ready: boolean };
const NOTHING: Done = { records: [], now: new Map(), keys: new Set(), error: null, ready: false };

let state = NOTHING;
let asked = false;
const listeners = new Set<() => void>();
function put(a: { view: { records: readonly DoneRecord[] } } | { error: string }) {
  if ("view" in a) {
    const now = doneNow(a.view.records);
    state = { records: a.view.records, now, keys: new Set(now.keys()), error: null, ready: true };
  } else state = { ...state, error: a.error };
  listeners.forEach((f) => f());
}
const load = () => void call<{ records: readonly DoneRecord[] }>("/done").then(put);
function listen(f: () => void) {
  listeners.add(f);
  if (HELPER && !asked) { asked = true; load(); window.addEventListener("focus", load); }
  return () => listeners.delete(f);
}
export const useDone = () => useSyncExternalStore(listen, () => state, () => NOTHING);

/** Said at the top while the page does not know what was marked done. Null when it knows, or when there is no helper to ask. */
export const unknownDone = (d: { ready: boolean; error: string | null }, helper = HELPER): string | null =>
  !helper || d.ready ? null : `What you marked done is not left out below. ${d.error ?? "Asking the helper."}`;

/** Null when it was saved. Otherwise the reason why not. */
async function save(r: DoneRequest): Promise<string | null> {
  const a = await call<{ records: readonly DoneRecord[] }>("/done", r);
  if ("error" in a) return a.error;
  put(a);
  return null;
}

const TEXT = { fontSize: 14, lineHeight: 1.6 } as const;
/* kept while the page is open, so it is typed once */
let lastName = "";

function Labelled({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return <div className="stack" style={{ gap: 4, minWidth: 0 }}><label htmlFor={id} style={{ fontSize: 13, fontWeight: 600 }}>{label}</label>{children(id)}</div>;
}

function Form({ what, target, onDone }: { what: DoneRecord["what"]; target: { key: string; covers: string }; onDone?: () => void }) {
  const today = dateInIndia(Date.now());
  const [by, setBy] = useState(lastName);
  const [on, setOn] = useState(today);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const wide = { ...inputStyle, minWidth: 0 };
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    lastName = by;
    const why = await save({ ...target, what, by, on: what === "Done" ? on : today, note });
    setBusy(false);
    setError(why);
    if (!why) { setNote(""); onDone?.(); }
  };
  return (
    <form onSubmit={send} className="stack" style={{ gap: 10 }}>
      <div className="grid cols-2" style={{ gap: 10, alignItems: "start" }}>
        <Labelled label="Your name">{(id) => <input id={id} value={by} autoComplete="off" onChange={(e) => setBy(e.target.value)} style={wide} />}</Labelled>
        {what === "Done" ? <Labelled label="Done on">{(id) => <input id={id} type="date" max={today} value={on} onChange={(e) => setOn(e.target.value)} style={wide} />}</Labelled> : null}
      </div>
      <Labelled label={what === "Done" ? "Proof: receipt number, or where the paper is kept. No client names" : "Why do you take it back?"}>
        {(id) => <textarea id={id} rows={2} value={note} onChange={(e) => setNote(e.target.value)} style={wide} />}
      </Labelled>
      {error ? <p role="alert" style={TEXT}><b>{error}</b></p> : null}
      <div><button type="submit" disabled={busy} className="cta">{what === "Done" ? "Mark as done" : "Undo"}</button></div>
    </form>
  );
}

const sayRecord = (r: DoneRecord) => `${r.what === "Done" ? "Done" : "Taken back"} on ${formatDate(r.on)} by ${r.by}. ${r.what === "Done" ? "Proof" : "Reason"}: ${r.note}`;
const written = (r: DoneRecord) => new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(r.at));

function History({ of }: { of: string }) {
  const all = historyOf(useDone().records, of);
  if (!all.length) return null;
  return (
    <Group title="History of this duty" count={all.length}>
      <ul className="stack" style={{ gap: 8, paddingLeft: 20, ...TEXT }}>
        {all.map((r) => <li key={r.key + r.at} style={{ overflowWrap: "anywhere" }}><b>{r.covers}.</b> {sayRecord(r)}. <span className="dim60">Saved {written(r)}.</span></li>)}
      </ul>
    </Group>
  );
}

/** Under a duty: mark it done for this period, or take that back. */
export function DoneBox({ target }: { target: { key: string; covers: string } | null }) {
  const { now, error, ready } = useDone();
  if (!HELPER) return null;
  if (!ready) return <p style={TEXT}>{error ?? "Asking the helper what is marked done."}</p>;
  if (!target) return <p style={TEXT}>Enter the day it happened above. Then you can mark it done for that day.</p>;
  const mine = now.get(target.key);
  return (
    <div className="stack" style={{ gap: 12 }}>
      <p style={{ ...TEXT, overflowWrap: "anywhere" }}><b>{target.covers}.</b> {mine ? `${sayRecord(mine)}.` : "Not marked done."}</p>
      <Form key={target.key + (mine ? "undo" : "done")} what={mine ? "Undone" : "Done"} target={target} />
      <History of={target.key} />
    </div>
  );
}

/** Everything that is marked done now. */
export function DoneList() {
  const { now, error, ready } = useDone();
  if (!HELPER) return <p style={TEXT}>This page alone cannot save what you did. On your own computer, start the helper with <code>node helper/start.mjs</code> to mark duties done.</p>;
  if (!ready) return <p style={TEXT}>{error ?? "Asking the helper what is marked done."}</p>;
  if (!now.size) return <p style={TEXT}>Nothing yet. Open a duty and use &ldquo;Mark as done&rdquo;.</p>;
  return (
    <>
      {error ? <p role="alert" style={TEXT}><b>{error}</b></p> : null}
      <Group title="Marked done" count={now.size}>
        {[...now.values()].map((r) => (
          <details key={r.key} className="panel">
            <summary className="row wrap" style={{ padding: "12px 18px", gap: "6px 18px" }}>
              <b style={{ fontSize: 14, flex: "0 0 168px" }}>{formatDate(r.on)}</b>
              <span className="stack" style={{ gap: 3, flex: "1 1 220px", minWidth: 0 }}><span style={{ fontSize: 15, fontWeight: 600 }}>{r.title}</span><span className="small">{r.covers}. By {r.by}.</span></span>
              <span className="chip" data-tone="met">Done</span>
            </summary>
            <div style={{ padding: "4px 18px 20px" }}><DoneBox target={{ key: r.key, covers: r.covers }} /></div>
          </details>
        ))}
      </Group>
    </>
  );
}
