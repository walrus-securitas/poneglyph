"use client";

import { Fragment, useState, useSyncExternalStore, type ReactNode } from "react";
import { PageHead } from "@/components/ui";
import { forPms, sayFirms } from "@/lib/rule-watch/firms";
import { inDemo } from "@/lib/rule-watch/demo-data";
import { sayDate, wholeDuty } from "@/lib/rule-watch/publish";
import { deadlineText, lastDayText, placeOf, sayTime, startText, type Place } from "@/lib/rule-watch/say";
import type { Action, Decision, HelperView, Proposal, Sorted, WatchItem } from "@/lib/rule-watch/types";
import { Group } from "../compliance-calendar/Group";
import { OpenWord } from "../compliance-calendar/ItemRow";
import { EditForm, FIELD } from "./EditForm";
import { HELPER, useHelper } from "./helper";

const TEXT = { fontSize: 14, lineHeight: 1.6 } as const;
const LINK = { textDecoration: "underline" } as const;
const LIST = { gap: 4, paddingLeft: 20, ...TEXT, overflowWrap: "anywhere" } as const;
const SORT_TONE: Record<Sorted, string> = { Relevant: "met", Unsure: "at-risk", "Not relevant": "pending" };
const STATE_TONE: Record<Proposal["state"], string> = { Waiting: "at-risk", Approved: "met", Rejected: "pending" };

type Act = (a: Action) => Promise<string | null>;

const Chip = ({ tone, children }: { tone: string; children: ReactNode }) => <span className="chip" data-tone={tone} style={{ whiteSpace: "normal" }}>{children}</span>;
const Out = ({ href, children }: { href: string; children: ReactNode }) => <a href={href} target="_blank" rel="noreferrer" style={LINK}>{children} (opens in a new tab)</a>;

/* the name stays in this browser, so it is typed once */
const NAME_KEY = "new-rules-name";
const listeners = new Set<() => void>();
const readName = () => { try { return localStorage.getItem(NAME_KEY) ?? ""; } catch { return ""; } };
const saveName = (v: string) => { try { localStorage.setItem(NAME_KEY, v); } catch { /* it is typed again next time */ } listeners.forEach((l) => l()); };
const useName = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, readName, () => "");

/** A reason, and the buttons that need one. A click counts once. */
function Decide({ label, buttons, onDone }: { label: string; buttons: readonly { text: string; main?: boolean; run: (by: string, why: string) => Promise<string | null> }[]; onDone?: () => void }) {
  const by = useName();
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const click = async (run: (by: string, why: string) => Promise<string | null>) => {
    if (busy) return;
    setBusy(true);
    const problem = await run(by, why);
    setBusy(false);
    setError(problem);
    if (!problem) { setWhy(""); onDone?.(); }
  };
  return (
    <div className="stack" style={{ gap: 8 }}>
      <input aria-label={`Reason: ${label}`} placeholder="Reason, kept in the record" value={why} style={FIELD} autoComplete="off" onChange={(e) => setWhy(e.target.value)} />
      <div className="row wrap" style={{ gap: 8 }}>
        {buttons.map((b) => (
          <button key={b.text} type="button" className="cta" data-variant={b.main ? undefined : "ghost"} disabled={busy} onClick={() => click(b.run)}>{b.text}</button>
        ))}
      </div>
      <p role="alert" className="small" style={{ color: "var(--orange)" }}>{error}</p>
    </div>
  );
}

function History({ rows }: { rows: readonly Decision[] }) {
  if (!rows.length) return null;
  return (
    <div>
      <p style={{ ...TEXT, fontWeight: 600 }}>Record</p>
      <ul className="stack" style={{ ...LIST, fontSize: 13 }}>{rows.map((h, n) => <li key={n}>{h.what} by {h.by}, {sayTime(h.at)}. Reason: {h.why}</li>)}</ul>
    </div>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return <p style={{ ...TEXT, overflowWrap: "anywhere" }}><b>{name}:</b> {children}</p>;
}

const isTest = (i: WatchItem) => i.found === "Test replay";

function Draft({ item, p, act, first, toDemo }: { item: WatchItem; p: Proposal; act: Act; first: boolean; toDemo: boolean }) {
  /* ten open drafts are too long to read. The first one shows what is inside */
  const [open, setOpen] = useState(first);
  const [edit, setEdit] = useState<Proposal["next"] | null>(null);
  const { next: n, old } = p;
  const send = (does: "approve" | "reject" | "undo") => (by: string, why: string) => act({ do: does, item: item.id, proposal: p.id, rev: p.rev, by, why });
  const change = (by: string, why: string) => act({ do: "edit", item: item.id, proposal: p.id, rev: p.rev, by, why, next: edit! });
  const undo = p.before.length ? [{ text: "Undo", run: send("undo") }] : [];
  return (
    <details aria-label={n.title} open={open} onToggle={(e) => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open); }} style={{ borderTop: "1.5px solid var(--ink-10)", paddingTop: 12 }}>
      <summary className="row wrap" style={{ gap: "6px 10px" }}>
        <h4 style={{ fontSize: 15, fontWeight: 600 }}>{n.title}</h4>
        <Chip tone="pending">{p.does}</Chip>
        <Chip tone={STATE_TONE[p.state]}>{p.state}</Chip>
        <span style={{ marginLeft: "auto" }}><OpenWord open={open} /></span>
      </summary>
      {open ? <div className="stack" style={{ gap: 12, paddingTop: 12 }}>{edit ? (
        <>
          <EditForm draft={edit} onChange={setEdit} />
          <Decide label={`edit of ${n.title}`} onDone={() => setEdit(null)} buttons={[{ text: "Save the edit", main: true, run: change }, { text: "Leave as it was", run: async () => { setEdit(null); return null; } }]} />
        </>
      ) : (
        <>
          <div className="grid cols-2" style={{ gap: 16, alignItems: "start" }}>
            <section className="stack" aria-label="Old" style={{ gap: 6, minWidth: 0 }}>
              <h5 style={{ fontSize: 14, fontWeight: 600 }} className="dim60">Old</h5>
              {old ? (
                <>
                  <p style={{ ...TEXT, fontWeight: 600 }}>{old.title}</p>
                  <p style={TEXT}>{old.duty}</p>
                  <Fact name="When">{old.when}</Fact>
                </>
              ) : <p style={TEXT}>Nothing like this in the calendar.</p>}
              {n.oldRule ? <Fact name="Rule before">{n.oldRule}</Fact> : null}
              {n.older ? <p className="small" style={{ overflowWrap: "anywhere" }}>{n.older.title}, paragraph {n.older.paragraph}: &ldquo;{n.older.quote}&rdquo;</p> : null}
            </section>
            <section className="stack" aria-label="New" style={{ gap: 6, minWidth: 0 }}>
              <h5 style={{ fontSize: 14, fontWeight: 600 }}>New</h5>
              {p.does === "Ends a duty" ? <p style={TEXT}><b>This duty ends.</b> Its last day is {lastDayText(p, item)}. {wholeDuty(n)}</p> : (
                <>
                  {n.more.length ? <ul className="stack" style={LIST}>{[n.duty, ...n.more.map((r) => r.says)].map((r) => <li key={r}>{r}</li>)}</ul> : <p style={TEXT}>{n.duty}</p>}
                  <Fact name="Deadline">{deadlineText(n.deadline)}</Fact>
                  <Fact name="Starts">{startText(n, item)}</Fact>
                  <Fact name="Who">{n.who}</Fact>
                  <Fact name="Binds">{sayFirms(n)}</Fact>
                </>
              )}
              {n.newRule ? <Fact name="Rule now">{n.newRule}</Fact> : null}
              {n.limit ? <Fact name="New number for the automatic check">{n.limit.amount <= 100 ? `${n.limit.amount}%` : `Rs ${n.limit.amount.toLocaleString("en-IN")}`} (&ldquo;{n.limit.quote}&rdquo;)</Fact> : null}
            </section>
          </div>
          <blockquote style={{ ...TEXT, borderLeft: "3px solid var(--ink-20)", paddingLeft: 12, overflowWrap: "anywhere" }}>
            Paragraph {n.paragraph}: &ldquo;{n.quote}&rdquo;
            {n.more.map((r) => <Fragment key={r.says}><br />Paragraph {r.paragraph}: &ldquo;{r.quote}&rdquo;</Fragment>)}
            {n.deadlineQuote ? <><br />Deadline: &ldquo;{n.deadlineQuote}&rdquo;</> : null}
            {n.startQuote ? <><br />Start: &ldquo;{n.startQuote}&rdquo;</> : null}
          </blockquote>
          {p.does !== "Ends a duty" && n.steps.length ? (
            <div>
              <p style={{ ...TEXT, fontWeight: 600 }}>Steps</p>
              <ol className="stack" style={LIST}>
                {n.steps.map((s, k) => <li key={k}>{s.action}. {s.role}. Keep: {s.evidence}. {s.daysBefore === null ? "" : s.daysBefore === 0 ? "Finish by the deadline. " : `Finish ${s.daysBefore === 1 ? "1 working day" : `${s.daysBefore} working days`} before it. `}<span className="dim60">{s.required ? "Asked for by SEBI." : "Our suggestion."}</span></li>)}
              </ol>
            </div>
          ) : null}
          {p.check.length ? (
            <div>
              <p style={{ ...TEXT, fontWeight: 600 }}>Check before you decide</p>
              <ul className="stack" style={LIST}>{p.check.map((c) => <li key={c}>{c}</li>)}</ul>
            </div>
          ) : null}
          {p.state === "Approved" && isTest(item) && !toDemo ? <p style={TEXT}><b>Test only.</b> It is not in the calendar.</p> : p.state === "Approved" ? (
            <p style={TEXT}>{toDemo ? <b>Demo data. </b> : null}It is in the <a href="/compliance-calendar/#approved" style={LINK}>Compliance Calendar</a>, the <a href="/compliance-brief/" style={LINK}>Compliance Brief</a> and <a href={`/documents-covered/${toDemo ? `#demo-${item.id}` : ""}`} style={LINK}>Documents Covered</a>. <a href="/rule-lab/" style={LINK}>Rule Lab</a> says whether an automatic check covers it.{forPms(n) ? "" : " It is shown there when you answer that you run such an AIF."}</p>
          ) : null}
          <History rows={p.history} />
          {item.stage === "Closed" ? null : (
            <Decide
              key={p.rev}
              label={n.title}
              buttons={p.state === "Waiting"
                ? [{ text: "Approve", main: true, run: send("approve") }, { text: "Edit", run: async () => { setEdit(n); return null; } }, { text: "Reject", run: send("reject") }, ...undo]
                : undo}
            />
          )}
        </>
      )}</div> : null}
    </details>
  );
}

function Doc({ item, act, toDemo = inDemo() }: { item: WatchItem; act: Act; toDemo?: boolean }) {
  const send = (does: "draft" | "close" | "reopen" | "retry") => (by: string, why: string) => act({ do: does, item: item.id, by, why });
  const { file, draft, sorted } = item;
  const place = placeOf(item);
  const untouched = !item.proposals.some((p) => p.history.length);
  const buttons = item.stage === "Closed" ? [{ text: "Open again", run: send("reopen") }] : [
    ...(item.stage === "For the officer" && file?.state === "Text" ? [{ text: "Draft duties", main: true, run: send("draft") }] : []),
    ...(item.proposals.some((p) => p.state === "Approved") ? [] : [{ text: "Close this document", run: send("close") }]),
    ...(untouched && item.found !== "Gap in a list" && item.found !== "Held document gone" && (item.problem || item.stage === "Drafted" || file?.state === "Unreadable") ? [{ text: "Read it again", run: send("retry") }] : []),
  ];
  return (
    <li className="panel pad stack" style={{ gap: 12 }}>
      <div className="stack" style={{ gap: 6 }}>
        <div className="row wrap" style={{ gap: "6px 10px" }}>
          {sorted ? <Chip tone={SORT_TONE[sorted.as]}>{sorted.as}</Chip> : null}
          {item.found === "New document" ? null : <Chip tone="at-risk">{item.found}</Chip>}
        </div>
        <h3 style={{ fontSize: 16, fontWeight: 600, overflowWrap: "anywhere" }}><Out href={item.url}>{item.title}</Out></h3>
        <p className="small">{item.number ?? "No number"}. {item.date ? sayDate(item.date) : "No date"}. Seen in: {item.seenIn}. Found {sayTime(item.foundAt)}.</p>
        {sorted ? <Fact name="Why">{sorted.why}</Fact> : null}
        {file ? (
          <p className="small" style={{ overflowWrap: "anywhere" }}>
            <Out href={file.url}>The official file</Out>. {file.pages ? `${file.pages} pages. ` : ""}{file.state === "Text" ? "" : `${file.state}. `}Saved {sayTime(file.savedAt)}. File fingerprint <span className="tnum" title={`SHA-256 ${file.sha256}`}>{file.sha256.slice(0, 16)}</span>
          </p>
        ) : null}
      </div>
      {item.warnings.length ? <ul className="stack" style={LIST}>{item.warnings.map((w) => <li key={w}><b>Note:</b> {w}</li>)}</ul> : null}
      {item.problem ? <p role="status" style={TEXT}><b>Not finished:</b> {item.problem.text} Tried {item.problem.tries === 1 ? "once" : `${item.problem.tries} times`}, last on {sayTime(item.problem.at)}. It is tried again at the next check.</p> : null}
      {draft ? <p className="small">Drafted by {draft.by}, {sayTime(draft.at)}. {item.proposals.length} {item.proposals.length === 1 ? "draft" : "drafts"}.{draft.note ? ` Its note: ${draft.note}` : ""}</p> : null}
      {item.proposals.map((p, n) => <Draft key={p.id} item={item} p={p} act={act} first={n === 0} toDemo={toDemo} />)}
      {draft?.rejected.length ? (
        <Group title="Thrown away before you saw them" count={draft.rejected.length}>
          <ul className="stack" style={LIST}>{draft.rejected.map((r, n) => <li key={n}><b>{r.title}.</b> {r.why} &ldquo;{r.quote}&rdquo;</li>)}</ul>
        </Group>
      ) : null}
      <History rows={item.history} />
      {place === "In progress" && !item.problem || !buttons.length ? null : (
        <div className="stack" style={{ gap: 6, borderTop: "1.5px solid var(--ink-10)", paddingTop: 12 }}>
          <p style={{ fontSize: 13, fontWeight: 600 }}>The whole document</p>
          <Decide label={`the document ${item.title}`} buttons={buttons} />
        </div>
      )}
    </li>
  );
}

function Status({ view, check }: { view: HelperView; check: () => Promise<void> }) {
  /* the last line is about the documents we hold. The others are lists */
  const [lists, held] = [view.sources.slice(0, -1), view.sources.at(-1)];
  const opened = lists.filter((s) => s.ok).length;
  return (
    <section aria-label="The last check" className="panel pad stack" style={{ gap: 10, marginBottom: 28 }}>
      <div className="row between wrap" style={{ gap: 10 }}>
        <p role="status" style={TEXT}>
          {view.busy ? <b>{view.busy}</b> : view.lastCheck ? <><b>Last check:</b> {sayTime(view.lastCheck)}.{view.nextCheck ? ` Next: ${sayTime(view.nextCheck)}.` : ""}</> : "Not checked yet."}
        </p>
        <button type="button" className="cta" onClick={() => void check()}>Check now</button>
      </div>
      {lists.length ? <p style={TEXT}>{opened} of {lists.length} official lists opened. Documents we hold: {held?.text.split(" Could not be checked:")[0]}{held?.text.includes("Could not be checked:") ? " The others are named below." : ""}</p> : null}
      <Group title="What was checked" count={view.sources.length}>
        <ul className="stack" style={LIST}>
          {view.sources.map((s) => <li key={s.name}><b>{s.name}:</b> {s.ok ? "" : "Attention. "}{s.text}</li>)}
        </ul>
        <p className="small">
        Drafts are written by {view.ai}. The document goes to that service. No client or firm data goes with it.
        {view.before ? ` ${view.before.count} documents from before ${sayDate(view.before.day)}, or without a date, were already listed at the first check. They were not sorted here.` : ""}
        </p>
      </Group>
      <p className="small"><b>Not looked at here:</b> {view.notWatched.join("; ")}. Look at these yourself.</p>
    </section>
  );
}

/** Why a live run cannot work now, or null. */
function liveProblem({ sources, items, replay }: HelperView): string | null {
  if (sources.length && !sources.some((s) => s.ok)) return "SEBI's site cannot be reached, so there is no live check. Is this computer online?";
  const failed = [...(replay?.items ?? []), ...items].find((i) => i.problem);
  return failed ? `The last live run did not finish. ${failed.problem!.text}` : null;
}

/** Said at the top when the internet or the AI fails, with the recorded run in its place. */
function NoLive({ why, replay, start }: { why: string; replay: HelperView["replay"]; start: (recorded: boolean) => Promise<void> }) {
  return (
    <section role="alert" aria-label="No live run" className="panel pad stack" style={{ gap: 10, marginBottom: 20, borderColor: "var(--orange)" }}>
      <p style={{ ...TEXT, overflowWrap: "anywhere" }}><b>Not live now.</b> {why}</p>
      {replay?.hasRecording && !replay.recordedAt ? (
        <div className="row wrap" style={{ gap: "8px 14px" }}>
          <button type="button" className="cta" onClick={() => void start(true).then(() => document.getElementById("test-replay")?.scrollIntoView())}>Show the recorded test</button>
          <span className="small">A real run of the {replay.name}, saved earlier. It is not live.</span>
        </div>
      ) : null}
    </section>
  );
}

/** One circular that we hold, run again as if it were new. Kept apart from everything else. */
function TestReplay({ replay, act, start }: { replay: NonNullable<HelperView["replay"]>; act: Act; start: (recorded: boolean) => Promise<void> }) {
  const test: Act = (a) => act({ ...a, test: true });
  return (
    <section id="test-replay" aria-label="Test replay" className="stack" style={{ gap: 12, margin: "40px 0 0", scrollMarginTop: 70, padding: 18, border: "2px dashed var(--ink-20)", borderRadius: 12 }}>
      <div className="row between wrap" style={{ gap: 10 }}>
        <h2 className="display" style={{ fontSize: 25 }}>{replay.recordedAt ? "Recorded test" : "Test replay"}</h2>
        <div className="row wrap" style={{ gap: 8 }}>
          <button type="button" className="cta" disabled={!!replay.busy} onClick={() => void start(false)}>Replay {replay.name}, live</button>
          {replay.hasRecording ? <button type="button" className="cta" data-variant="ghost" disabled={!!replay.busy} onClick={() => void start(true)}>Show the recorded test</button> : null}
        </div>
      </div>
      {replay.recordedAt ? <p role="status" style={{ ...TEXT, borderLeft: "3px solid var(--orange)", paddingLeft: 12 }}><b>Recorded test. This is not live.</b> A real run, saved on {sayTime(replay.recordedAt)} and shown again. You can try the buttons.</p> : null}
      <p style={TEXT}>What happens when a new circular comes in? This takes the {replay.name}, which we hold already, as if it came in today: found, read, sorted, drafted by the AI, then your decision. A live run takes about two minutes. <b>{replay.toDemo ? "It is only a test. What you approve goes to the calendar of this demo, marked \"Demo data\". Real records do not change." : "It is only a test. Nothing here reaches the calendar."}</b></p>
      {replay.busy ? <p role="status" style={TEXT}><b>{replay.busy}</b></p> : null}
      {replay.items.length ? <ul className="stack" style={{ listStyle: "none", gap: 14 }}>{replay.items.map((i) => <Doc key={i.id} item={i} act={test} toDemo={replay.toDemo} />)}</ul> : null}
      {replay.ours.length ? (
        <Group title="Our own duties from this circular, checked by hand" count={replay.ours.length}>
          <ul className="stack" style={LIST}>{replay.ours.map((o) => <li key={o.id}><b>{o.title}.</b> {o.duty} {o.when}.</li>)}</ul>
        </Group>
      ) : null}
    </section>
  );
}

const PLACES: readonly { place: Place; empty: string }[] = [
  { place: "Waiting for you", empty: "Nothing is waiting for you." },
  { place: "In progress", empty: "" },
];

function Lists({ view, act }: { view: HelperView; act: Act }) {
  const name = useName();
  const newest = [...view.items].sort((a, b) => (b.date ?? b.foundAt).localeCompare(a.date ?? a.foundAt));
  const inPlace = (p: Place) => newest.filter((i) => placeOf(i) === p);
  const rows = (items: readonly WatchItem[]) => <ul className="stack" style={{ listStyle: "none", gap: 14 }}>{items.map((i) => <Doc key={i.id} item={i} act={act} />)}</ul>;
  return (
    <>
      <div className="stack" style={{ gap: 4, maxWidth: 360, marginBottom: 24 }}>
        <label htmlFor="new-rules-name" style={{ fontSize: 14, fontWeight: 600 }}>Your name, for the record</label>
        <input id="new-rules-name" value={name} style={FIELD} autoComplete="off" onChange={(e) => saveName(e.target.value)} />
      </div>
      {PLACES.map(({ place, empty }) => {
        const items = inPlace(place);
        return items.length || empty ? (
          <section key={place} aria-label={place} className="stack" style={{ gap: 12, marginBottom: 32 }}>
            <h2 className="display" style={{ fontSize: 25 }}>{place} ({items.length})</h2>
            {items.length ? rows(items) : <p style={TEXT}>{empty}</p>}
          </section>
        ) : null;
      })}
      <Group title="Already held" count={view.already.length}>
        <p style={TEXT}>SEBI lists these too, but we had read them before. They are not sorted or drafted again. A change in one of them is still noticed.</p>
        <ul className="stack" style={LIST}>
          {[...view.already].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")).map((d) => <li key={d.id}>{d.date ? `${sayDate(d.date)}. ` : ""}<Out href={d.url}>{d.title}</Out>. <b>{d.result.replace(/\.$/, "")}.</b></li>)}
        </ul>
      </Group>
      {(["Decided", "Not relevant"] as const).map((p) => <Group key={p} title={p} count={inPlace(p).length}>{rows(inPlace(p))}</Group>)}
    </>
  );
}

export function NewRules() {
  const { view, error, act, check, replay } = useHelper();
  return (
    <>
      <PageHead eyebrow="Sample firm (made up)" title={<>New <span className="accent grad">Rules</span></>} />
      <div className="stack" style={{ gap: 4, margin: "-14px 0 20px", ...TEXT }}>
        <p><b>Draft. Not legal advice. Needs compliance officer review before use.</b></p>
        <p>SEBI publishes. We find it, sort it and draft the duties. <b>You approve.</b> Nothing goes into the calendar before that.</p>
        {HELPER ? <p><a href="#test-replay" style={LINK}>See it work on one circular</a></p> : null}
      </div>
      {!HELPER ? (
        <div className="panel pad stack" style={{ gap: 8, ...TEXT }}>
          <p><b>This page needs the helper on your own computer.</b> The website itself does not look for new rules.</p>
          <p>In the project folder, run <code>node helper/start.mjs</code>. It starts this page and the helper together.</p>
        </div>
      ) : (
        <>
          {error ? <p role="alert" className="panel pad" style={{ ...TEXT, marginBottom: 20 }}><b>{error}</b></p> : null}
          {view && liveProblem(view) ? <NoLive why={liveProblem(view)!} replay={view.replay} start={replay} /> : null}
          {view ? <><Status view={view} check={check} /><Lists view={view} act={act} />{view.replay ? <TestReplay replay={view.replay} act={act} start={replay} /> : null}</> : error ? null : <p style={TEXT}>Asking the helper...</p>}
        </>
      )}
    </>
  );
}
