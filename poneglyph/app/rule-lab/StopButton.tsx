"use client";

import { useState } from "react";
import { formatDate } from "@/lib/compliance-calendar/engine";
import { sayMoney } from "@/lib/compliance-calendar/prepare";
import { MAY_CHANGE_NOTE } from "@/lib/compliance-calendar/types";
import { ACTIONS, EXAMPLES, isAifAction, type ActionId, type Example } from "@/lib/rule-lab/actions";
import { APPROVED_RULES, NO_CHECK } from "@/lib/rule-lab/approved";
import { FIELDS, type FieldId } from "@/lib/rule-lab/fields";
import { NEW_RULES_START } from "@/lib/rule-lab/replay";
import { actionOf, DATE_LABEL, fieldsToAsk, MODES, outcome, readTyped, STOP_WORD, tryAction, type ModeId, type StopResult } from "@/lib/rule-lab/stop";
import type { CaseFacts } from "@/lib/rule-lab/types";
import { inputStyle } from "../compliance-calendar/inputStyle";
import { useToday } from "../compliance-calendar/today";
import { LIST, OpenRow, Result, RuleLines, Section, SourceLines, TEXT } from "./parts";

type Typed = Partial<Record<FieldId, string>>;
interface Entry { n: number; action: string; on: string; result: StopResult; mode: string; what: string }

const read = (typed: Typed): CaseFacts =>
  Object.fromEntries(Object.entries(typed).map(([f, v]) => [f, readTyped(f as FieldId, v)]));
const asTyped = (e: Example): Typed => Object.fromEntries(Object.entries(e.answers).map(([f, v]) => [f, String(v)]));
const wide = { ...inputStyle, minWidth: 0 } as const;

function FieldInput({ id, value, missing, onChange }: { id: FieldId; value: string; missing: boolean; onChange: (v: string) => void }) {
  const f = FIELDS[id];
  const name = `stop-${id}`;
  const amount = f.kind === "money" ? readTyped(id, value) : "";
  const unread = f.kind !== "choice" && value.trim() !== "" && readTyped(id, value) === "";
  const note = [f.help, unread ? "This cannot be read. Type digits only." : null, typeof amount === "number" ? `Read as ${sayMoney(amount)}.` : null, missing ? "Missing." : null].filter(Boolean).join(" ");
  const props = { id: name, value, style: wide, "aria-invalid": missing || unread, "aria-describedby": note ? `${name}-note` : undefined };
  return (
    <div className="stack" style={{ gap: 4, minWidth: 0 }}>
      <label htmlFor={name} style={{ fontSize: 14, fontWeight: 600 }}>{f.label}{f.kind === "money" ? " (rupees)" : f.kind === "percent" ? " (%)" : ""}</label>
      {f.kind === "choice" ? (
        <select {...props} onChange={(e) => onChange(e.target.value)}>
          <option value="">Not known</option>
          {f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : (
        <input {...props} type={f.kind === "date" ? "date" : "text"} inputMode={f.kind === "date" ? undefined : "decimal"} autoComplete="off" onChange={(e) => onChange(e.target.value)} />
      )}
      {note ? <p id={`${name}-note`} className="small">{note}</p> : null}
    </div>
  );
}

function RulesTried({ result }: { result: StopResult }) {
  const rules = [...result.results.map((r) => r.rule), ...result.leftOut];
  if (!rules.length) return null;
  return (
    <OpenRow nested head={<span style={{ fontSize: 14, fontWeight: 600 }}>Rules for this action, with every exception we found ({rules.length})</span>}>
      {rules.map((r) => (
        <div key={r.id} className="stack" style={{ gap: 6, borderTop: "1.5px solid var(--ink-10)", paddingTop: 10 }}>
          <p><b>{r.name}.</b> {r.says}{result.leftOut.includes(r) ? <span className="dim60"> Not about this case.</span> : null}</p>
          <SourceLines sources={r.sources} />
          {r.exceptions?.length ? (
            <ul className="stack" style={LIST}>
              {r.exceptions.map((x) => <li key={x.why}><b>Exception:</b> {x.why}<SourceLines sources={[x.source]} /></li>)}
            </ul>
          ) : <p className="dim60">No exception found in the sources.</p>}
        </div>
      ))}
    </OpenRow>
  );
}

/** approved on the New Rules page, and tried by no check */
const UNCHECKED = APPROVED_RULES.filter((a) => !a.updated.length);

export function StopSection({ pms, aif }: { pms: boolean; aif: boolean }) {
  const forFirm = (id: ActionId) => (isAifAction(id) ? aif : pms);
  const [action, setAction] = useState<ActionId>(() => ACTIONS.find((a) => forFirm(a.id))!.id);
  const [typed, setTyped] = useState<Typed>({});
  const today = useToday() ?? "";
  const [picked, setPicked] = useState<string | null>(null);
  const on = picked ?? today;
  const [mode, setMode] = useState<ModeId>("log");
  const [checked, setChecked] = useState<{ on: string; result: StopResult } | null>(null);
  /* at midnight the date moves on, and the answer for yesterday goes */
  const result = checked?.on === on ? checked.result : null;
  const [waiting, setWaiting] = useState(false);
  const [log, setLog] = useState<readonly Entry[]>([]);

  /* any change clears the result, so an old answer never stands next to new facts */
  const change = (then: () => void) => { then(); setChecked(null); setWaiting(false); };
  const example = (e: Example) => change(() => { setAction(e.action); setTyped(asTyped(e)); });
  const ask = fieldsToAsk(action, read(typed));
  const now = actionOf(action);
  const next = result ? outcome(mode, result.verdict) : null;

  const write = (r: StopResult, what: string) =>
    setLog((l) => [{ n: l.length + 1, action: now.title, on, result: r, mode: MODES.find((m) => m.id === mode)!.name, what }, ...l]);
  const run = () => {
    const r = tryAction(action, read(typed), on);
    const o = outcome(mode, r.verdict);
    setChecked({ on, result: r });
    setWaiting(o.goesOn === "ask");
    if (o.goesOn !== "ask") write(r, o.goesOn === "yes" ? "Went on" : "Refused");
  };
  const decide = (what: string) => { setWaiting(false); write(result!, what); };

  return (
    <Section id="stop" title="Stop button" hint="Should this be allowed before it happens? Describe an action and check it on the rules of that day.">
      <p style={TEXT}><b>Simulation. Not connected to any real system.</b> It cannot stop or start a real payment or trade.</p>
      <div className="stack" style={{ gap: 6 }}>
        <p id="stop-examples" style={{ fontSize: 14, fontWeight: 600 }}>Try a made-up action</p>
        <div role="group" aria-labelledby="stop-examples" className="row wrap" style={{ gap: 8 }}>
          {EXAMPLES.filter((e) => forFirm(e.action)).map((e) => <button key={e.id} type="button" className="chip" style={{ whiteSpace: "normal", cursor: "pointer", textAlign: "left" }} onClick={() => example(e)}>{e.title}</button>)}
        </div>
      </div>

      <form className="panel pad stack" style={{ gap: 18 }} onSubmit={(e) => { e.preventDefault(); run(); }}>
        <div className="grid cols-2" style={{ gap: 16, alignItems: "start" }}>
          <div className="stack" style={{ gap: 4, minWidth: 0 }}>
            <label htmlFor="stop-action" style={{ fontSize: 14, fontWeight: 600 }}>What is about to happen?</label>
            <select id="stop-action" value={action} style={wide} onChange={(e) => change(() => setAction(e.target.value as ActionId))}>
              {ACTIONS.filter((a) => forFirm(a.id)).map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
            </select>
          </div>
          <div className="stack" style={{ gap: 4, minWidth: 0 }}>
            <label htmlFor="stop-date" style={{ fontSize: 14, fontWeight: 600 }}>{DATE_LABEL}</label>
            <input id="stop-date" type="date" value={on} style={wide} aria-describedby="stop-date-note" onChange={(e) => change(() => setPicked(e.target.value))} />
            <p id="stop-date-note" className="small">The date picks the rules. The new Regulations start on {formatDate(NEW_RULES_START)}.</p>
          </div>
          {ask.map((f) => (
            <FieldInput key={f} id={f} value={typed[f] ?? ""} missing={!!result?.missing.includes(FIELDS[f].label)} onChange={(v) => change(() => setTyped((t) => ({ ...t, [f]: v })))} />
          ))}
        </div>
        <fieldset className="stack" style={{ border: 0, padding: 0, gap: 6 }}>
          <legend style={{ fontSize: 14, fontWeight: 600, marginBottom: 6 }}>What should the button do with the result?</legend>
          {MODES.map((m) => (
            <label key={m.id} className="row" style={{ gap: 8, alignItems: "baseline", ...TEXT }}>
              <input type="radio" name="stop-mode" value={m.id} checked={mode === m.id} onChange={() => change(() => setMode(m.id))} />
              <span><b>{m.name}{m.id === MODES[0].id ? " (default)" : ""}.</b> {m.says}</span>
            </label>
          ))}
        </fieldset>
        <div><button type="submit" className="cta">Check this action</button></div>
      </form>

      <div role="status" className="stack" style={{ gap: 12 }}>
        {result && next ? (
          <div className="panel pad stack" style={{ gap: 14, ...TEXT }}>
            <div className="row wrap" style={{ gap: "6px 12px" }}><b style={{ fontSize: 16 }}>Result</b><Result verdict={result.verdict} word={STOP_WORD[result.verdict]} /></div>
            <p>{waiting || next.goesOn !== "ask" ? next.text : log[0]?.what + "."}</p>
            {waiting ? (
              <div className="row wrap" style={{ gap: 10 }}>
                <button type="button" className="cta" onClick={() => decide("A person did not let it go on")}>Do not go on</button>
                <button type="button" className="chip" style={{ cursor: "pointer" }} onClick={() => decide("A person let it go on after the warning")}>Go on after the warning</button>
              </div>
            ) : null}
            {result.missing.length ? <div><b>Missing information</b><ul style={LIST}>{result.missing.map((m) => <li key={m}>{m}</li>)}</ul></div> : null}
            {result.problems.length ? <div><b>This cannot be right, or we cannot check it</b><ul style={LIST}>{result.problems.map((m) => <li key={m}>{m}</li>)}</ul></div> : null}
            {result.results.map((r) => <RuleLines key={r.rule.id} r={r} />)}
            {!result.results.length && !result.missing.length && !result.problems.length ? <p>None of the rules we try for this action is about this case, so nothing was found. Open the list below to see which rules they are.</p> : null}
            {result.mayChange ? <p>Some of this comes from SEBI papers written before the new Regulations. {MAY_CHANGE_NOTE}.</p> : null}
            <p><b>Not checked here:</b> {now.notChecked}</p>
            {UNCHECKED.length ? <p><b>{NO_CHECK}</b> for these rules from the New Rules page: {UNCHECKED.map((a) => `${a.title} (from ${formatDate(a.startsOn)})`).join("; ")}.</p> : null}
          </div>
        ) : null}
      </div>
      {result ? <RulesTried result={result} /> : null}

      <OpenRow head={<span style={{ fontSize: 14, fontWeight: 600 }}>Log ({log.length})</span>}>
        <p>The log is only on this page. It is gone when you close or reload it.</p>
        {log.length ? (
          <ol className="stack" style={{ gap: 8, listStyle: "none" }}>
            {log.map((e) => (
              <li key={e.n} className="row wrap" style={{ gap: "4px 10px" }}>
                <b>{e.n}.</b><span>{e.action}, {e.on ? formatDate(e.on) : "no date"}.</span>
                <Result verdict={e.result.verdict} word={STOP_WORD[e.result.verdict]} />
                <span>{e.mode} mode: {e.what}.{e.result.missing.length ? ` Missing: ${e.result.missing.join("; ")}.` : ""}</span>
              </li>
            ))}
          </ol>
        ) : <p>Nothing checked yet.</p>}
      </OpenRow>
    </Section>
  );
}
