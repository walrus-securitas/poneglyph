"use client";

import { useMemo } from "react";
import { formatDate } from "@/lib/compliance-calendar/engine";
import { addCalendarDays } from "@/lib/compliance-calendar/dates";
import { NO_CHECK } from "@/lib/rule-lab/approved";
import { NEW_RULES_START, notReplayed, OLD_RULES_END, replayAifTopics, replayApproved, replayTopics, type ApprovedReplay, type Replay, type ReplayTopic } from "@/lib/rule-lab/replay";
import { EXCHANGE_DAYS } from "@/lib/compliance-calendar/holidays";
import { SAMPLE_FIRM } from "@/lib/rule-lab/sample-cases";
import type { CheckResult } from "@/lib/rule-lab/types";
import { Group } from "../compliance-calendar/Group";
import { LINK, LIST, OpenRow, Result, RuleLines, Section, TEXT } from "./parts";

const word = (r: CheckResult) => r.verdict ?? "No such rule";

/** "Breach → Needs officer decision", and how many cases */
function movements(replays: readonly Replay[]): [string, number][] {
  const out = new Map<string, number>();
  for (const r of replays) if (r.changed) out.set(`${word(r.old)} → ${word(r.new)}`, (out.get(`${word(r.old)} → ${word(r.new)}`) ?? 0) + 1);
  return [...out].sort((a, b) => b[1] - a[1]);
}

function Side({ title, result }: { title: string; result: CheckResult }) {
  return (
    <div className="stack" style={{ gap: 10, minWidth: 0 }}>
      <h4 className="mono-label dim60" style={{ fontSize: 12 }}>{title}</h4>
      {result.results.length === 1 ? null : <div><Result verdict={result.verdict} /></div>}
      {result.missing.length ? <p><b>Missing:</b> {result.missing.join(", ")}.</p> : null}
      {result.verdict ? null : <p>These Regulations have no such rule, so nothing was checked.</p>}
      {result.results.map((r) => <RuleLines key={r.rule.id} r={r} />)}
    </div>
  );
}

function CaseRow({ r, starts = NEW_RULES_START }: { r: Replay; starts?: string }) {
  return (
    <OpenRow
      nested
      head={<span style={{ fontSize: 14, fontWeight: 600 }}>{r.case.title}</span>}
      side={
        <span className="row wrap" style={{ gap: 6 }}>
          <span className="small">Old</span><Result verdict={r.old.verdict} />
          <span className="small">New</span><Result verdict={r.new.verdict} />
        </span>
      }
    >
      <p><b>{r.changed ? "The result changes." : "The result does not change."}</b> {r.reason}</p>
      <div className="grid cols-2" style={{ gap: 24, alignItems: "start" }}>
        <Side title={`Old rules, until ${formatDate(addCalendarDays(starts, -1))}`} result={r.old} />
        <Side title={`New rules, from ${formatDate(starts)}`} result={r.new} />
      </div>
      <div className="stack" style={{ gap: 6 }}>
        <h4 className="mono-label dim60" style={{ fontSize: 12 }}>Timeline</h4>
        <ol className="stack" style={{ gap: 4, listStyle: "none" }}>
          {r.timeline.map((t) => (
            <li key={t.date + t.kind + t.text} className="row wrap" style={{ gap: "0 10px", alignItems: "baseline" }}>
              <b style={{ minWidth: 150 }}>{formatDate(t.date)}</b>
              <span>{t.text}{t.kind === "What happened" || t.kind === "Next" ? "" : ` (${t.kind.toLowerCase()})`}</span>
            </li>
          ))}
        </ol>
      </div>
    </OpenRow>
  );
}

function TopicRow({ t }: { t: ReplayTopic }) {
  const changed = t.replays.filter((r) => r.changed).length;
  return (
    <OpenRow
      head={
        <>
          <span style={{ fontSize: 15, fontWeight: 600 }}>{t.title}</span>
          <span className="small">
            The result changes in {changed} of {t.replays.length} cases. New rules from {formatDate(t.startsOn)}.
            {t.extraTimeEnds ? ` Extra time until ${formatDate(t.extraTimeEnds)}.` : ""}
          </span>
          <span className="small"><b>Affected:</b> {t.who}.</span>
        </>
      }
    >
      {t.changes.length ? (
        <div className="stack" style={{ gap: 4 }}>
          <b>What changes</b>
          {t.changes.map((c) => <p key={c.newRule}><b>Before:</b> {c.oldRule} <b>Now:</b> {c.newRule}</p>)}
        </div>
      ) : <p>Most of these rules stay the same. The cases show it.</p>}
      <div className="stack" style={{ gap: 6 }}>
        <b>Steps to fix it</b>
        <ol className="stack" style={LIST}>
          {t.steps.map((s) => <li key={s.id + s.action}>{s.action}. <span className="dim60">{s.suggestedRole}. {s.label}.</span></li>)}
        </ol>
      </div>
      <div className="stack" style={{ gap: 8 }}>
        <b>Cases ({t.replays.length})</b>
        {t.replays.map((r) => <CaseRow key={r.case.id} r={r} starts={t.startsOn} />)}
      </div>
    </OpenRow>
  );
}

/** Rules that came in through the New Rules page. */
function Approved({ rows }: { rows: readonly ApprovedReplay[] }) {
  return (
    <Group title="Approved on the New Rules page" count={rows.length}>
      {rows.map(({ rule: a, replays }) => (
        <OpenRow
          key={a.title + a.startsOn}
          head={
            <>
              <span style={{ fontSize: 15, fontWeight: 600 }}>{a.title}</span>
              <span className="small">From {formatDate(a.startsOn)}. {a.before ? `Changes: ${a.before}.` : "A new duty."} <b>{replays.length ? `Tried on ${replays.length} past cases.` : `${NO_CHECK}.`}</b></span>
            </>
          }
        >
          {replays.length ? replays.map((r) => <CaseRow key={r.case.id} r={r} starts={a.startsOn} />) : <p>No sample case or check covers this rule. It is in the <a href="/compliance-calendar/" style={LINK}>Compliance Calendar</a> with its steps and source.</p>}
          {a.stopped.length ? <p><b>Checks that no longer answer from that day:</b> {a.stopped.map((r) => r.name).join("; ")}. The officer decides.</p> : null}
        </OpenRow>
      ))}
    </Group>
  );
}

export function ReplaySection({ pms, aif }: { pms: boolean; aif: boolean }) {
  const approved = useMemo(() => replayApproved(), []);
  const topics = useMemo(() => (pms ? replayTopics() : []), [pms]);
  const rest = useMemo(() => (pms ? notReplayed() : []), [pms]);
  const forAif = useMemo(() => (aif ? replayAifTopics() : []), [aif]);
  const all = [...topics, ...forAif].flatMap((t) => t.replays);
  const moves = movements(all);
  const changed = all.filter((r) => r.changed).length;
  return (
    <Section
      id="replay"
      title="Rule Replay"
      hint={`If the rules change, what would have happened to our past cases? Each case is tried on the rules that apply until ${formatDate(OLD_RULES_END)} and on those from ${formatDate(NEW_RULES_START)}.`}
    >
      {pms ? <div className="panel pad stack" style={{ gap: 8, ...TEXT }}>
        <p style={{ fontSize: 16 }}><b>{changed} of {all.length} sample cases get a different result under the new rules.</b></p>
        <ul className="stack" style={LIST}>{moves.map(([m, n]) => <li key={m}>{m}: <b>{n}</b></li>)}</ul>
        <p className="dim60">{SAMPLE_FIRM.name}. {SAMPLE_FIRM.about}</p>
      </div> : null}
      {topics.map((t) => <TopicRow key={t.id} t={t} />)}
      {forAif.map((t) => <TopicRow key={t.id} t={t} />)}
      {approved.length ? <Approved rows={approved} /> : null}
      {rest.length ? <Group title="Rules that change but are not tried here" count={rest.length}>
        <p style={TEXT}>These change with the 2026 Regulations too, but a past case would not show it, or the details are not out yet. See them in the <a href="/compliance-calendar/" style={LINK}>Compliance Calendar</a>.</p>
        <ul className="stack" style={LIST}>{rest.map((i) => <li key={i.id}><b>{i.title}.</b> {i.change!.newRule}</li>)}</ul>
      </Group> : null}
      <OpenRow head={<span style={{ fontSize: 14, fontWeight: 600 }}>How the replay works, and its limits</span>}>
        <ul className="stack" style={LIST}>
          <li>The firm and every case are made up. They were chosen to reach the edges of each rule, so the counts say nothing about how often this happens in a real firm.</li>
          <li>An old case is tried on the new rule as if it had already applied, with any extra time over. In fact the new rules cover only what happens from {formatDate(NEW_RULES_START)}, and old investments when their extra time ends.</li>
          <li>Working days are Monday to Friday. {EXCHANGE_DAYS.label}, come from the exchanges&rsquo; own notices. If a result depends on whether they count, it goes to the officer. The list is in the <a href="/compliance-calendar/" style={LINK}>Compliance Calendar</a>, under &ldquo;About this page&rdquo;.</li>
          <li>&ldquo;No such rule&rdquo; means that side has no rule on this, so nothing was checked.</li>
        </ul>
      </OpenRow>
    </Section>
  );
}
