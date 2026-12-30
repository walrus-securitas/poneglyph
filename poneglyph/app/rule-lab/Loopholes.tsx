"use client";

import { formatDate } from "@/lib/compliance-calendar/engine";
import { OPEN_QUESTIONS } from "@/lib/compliance-calendar/open-questions";
import type { PageFindings } from "@/lib/rule-lab/finder";
import { NEW_RULES_START, OLD_RULES_END } from "@/lib/rule-lab/replay";
import { Group } from "../compliance-calendar/Group";
import { LIST, OpenRow, Question, Result, Section, SourceLines, TEXT } from "./parts";

type Searched = PageFindings["searches"][number];
type Finding = Searched["findings"][number];

const count = (n: number) => n.toLocaleString("en-IN");
const Title = ({ children }: { children: string }) => <span style={{ fontSize: 14, fontWeight: 600 }}>{children}</span>;
const Sub = ({ children }: { children: string }) => <h3 className="display" style={{ fontSize: 19, marginTop: 8 }}>{children}</h3>;

function Standing({ open }: { open: boolean }) {
  return (
    <span className="chip" data-tone={open ? "at-risk" : "gap"} style={{ whiteSpace: "normal" }}>
      {open ? "Only an open question stands in the way" : "Nothing we found stops this"}
    </span>
  );
}

/** Empty for a rule that the new Regulations do not touch. */
const when = (rulesOf: readonly string[]) =>
  !rulesOf.length ? "" : rulesOf.length > 1 ? `Before and after ${formatDate(NEW_RULES_START)}` : rulesOf[0] === "old" ? `Until ${formatDate(OLD_RULES_END)}` : `From ${formatDate(NEW_RULES_START)}`;

function Control({ texts }: { texts: readonly string[] }) {
  return (
    <div className="stack" style={{ gap: 4 }}>
      <b>Suggested control</b>
      {texts.map((t) => <p key={t}>{t}</p>)}
    </div>
  );
}

/** One gap. Its answer may differ before and after the new Regulations. */
function FindingRow({ variants, tried }: { variants: readonly Finding[]; tried: number }) {
  const [first] = variants;
  return (
    <OpenRow
      nested
      head={<><Title>{first.title}</Title><span className="small">{first.end}</span></>}
      side={
        <span className="stack" style={{ gap: 6 }}>
          {variants.map((f) => <span key={f.rulesOf.join()} className="row wrap" style={{ gap: "4px 8px" }}><span className="small">{when(f.rulesOf)}</span><Standing open={f.questions.length > 0} /></span>)}
        </span>
      }
    >
      {variants.map((f) => (
        <div key={f.rulesOf.join()} className="stack" style={{ gap: 6 }}>
          <b>Sample case (made up){variants.length > 1 ? `. ${when(f.rulesOf)}` : ""}</b>
          <p>{f.startSays}.</p>
          <ol className="stack" style={LIST}>
            {f.example.map((e, n) => <li key={n}>{e.text}. <span className="dim60">{e.result}.</span></li>)}
          </ol>
          <p><b>End:</b> {f.end}</p>
          <p className="dim60">{count(f.count)} of {count(tried)} sequences have this gap. This is the shortest.</p>
          {f.questions.map((q) => <Question key={q} number={q} />)}
        </div>
      ))}
      <Control texts={first.controls} />
      {first.intended.map((t) => <p key={t}>{t}</p>)}
      <div className="stack" style={{ gap: 4 }}><b>Source</b><SourceLines sources={first.sources} /></div>
    </OpenRow>
  );
}

/** The same gap under both versions of the rules is one gap. */
const byGap = (s: Searched): Finding[][] => {
  const out = new Map<string, Finding[]>();
  for (const f of s.findings) out.set(f.title, [...(out.get(f.title) ?? []), f]);
  return [...out.values()];
};

function SearchRow({ s, aif = false }: { s: Searched; aif?: boolean }) {
  const found = byGap(s);
  return (
    <div className="panel pad stack" style={{ gap: 14, ...TEXT }}>
      <h4 style={{ fontSize: 16, fontWeight: 600 }}>{s.title}</h4>
      <p><b>Purpose.</b> <i>Our interpretation, needs officer review.</i> {s.purpose}</p>
      <p>{count(s.tried)} sequences tried. {found.length ? `Gaps found: ${found.length}.` : "None found within these limits."}</p>
      {found.map((variants) => <FindingRow key={variants[0].title} variants={variants} tried={s.tried} />)}
      <OpenRow nested head={<Title>Limits of this search</Title>}>
        <ul className="stack" style={LIST}>{s.limits.map((l) => <li key={l}>{l}</li>)}</ul>
        {aif ? null : <p>Tried on the last day of the old rules and the first day of the new ones.</p>}
        <p><b>Not tried:</b> {s.notTried}</p>
      </OpenRow>
      <OpenRow nested head={<Title>{`Rules that stop a sequence (${s.closed.length})`}</Title>}>
        <p>These are not gaps. The number says how many sequences the rule stopped. More than one rule can stop the same one.</p>
        <ul className="stack" style={LIST}>{s.closed.map((c) => <li key={c.id}>{c.name}: <b>{count(c.count)}</b></li>)}</ul>
      </OpenRow>
      <OpenRow nested head={<Title>{`Paragraphs that might have closed a gap, but do not (${s.related.length})`}</Title>}>
        {s.related.map((r) => <div key={r.source.doc + r.source.paragraph + r.says} className="stack" style={{ gap: 4 }}><p>{r.says}</p><SourceLines sources={[r.source]} /></div>)}
      </OpenRow>
    </div>
  );
}

function Unclear({ questions }: { questions: typeof OPEN_QUESTIONS }) {
  return questions.map((q) => (
    <OpenRow key={q.number} nested head={<><Title>{q.question}</Title><span className="small"><b>Suggested control:</b> {q.choice}</span></>}>
      <p><b>Question {q.number} for the officer. Why this choice:</b> {q.why}</p>
      <SourceLines sources={q.sources} />
    </OpenRow>
  ));
}

/** Only for a firm that runs an AIF. */
function ForAif({ found }: { found: PageFindings["aif"] }) {
  const questions = OPEN_QUESTIONS.filter((q) => found.unclear.includes(q.number));
  return (
    <>
      <Sub>For your AIF</Sub>
      <p style={TEXT}>One search looks at the AIF rules. These rules of the Stop button have no search yet: {found.notSearched.join("; ")}.</p>
      {found.searches.map((s) => <SearchRow key={s.id} s={s} aif />)}
      <Group title="AIF: Other unclear wording" count={questions.length}><Unclear questions={questions} /></Group>
    </>
  );
}

/** What only a PMS has: the old and the new Regulations, and the searches on them. */
function ForPms({ found }: { found: PageFindings }) {
  const { searches, gaps, between, readings, unclear, notCovered } = found;
  const cases = searches.reduce((n, s) => n + byGap(s).length, 0);
  const questions = OPEN_QUESTIONS.filter((q) => unclear.includes(q.number));
  return (
    <>
      <div className="panel pad stack" style={{ gap: 8, ...TEXT }}>
        <ul className="stack" style={LIST}>
          <li>Cases that pass each check but miss the purpose: <b>{cases}</b></li>
          <li>Purchase dates that no rule covers: <b>{gaps.length}</b></li>
          <li>Rules that disagree: <b>{between.length + readings.length}</b></li>
          <li>Other unclear wording: <b>{questions.length}</b></li>
          <li>Rules approved on the New Rules page that this search does not cover yet: <b>{notCovered.approved.length}</b></li>
        </ul>
      </div>

      <Sub>Cases that pass each check but miss the purpose</Sub>
      {searches.map((s) => <SearchRow key={s.id} s={s} />)}

      <Sub>Purchase dates that no rule covers</Sub>
      {gaps.length ? gaps.map((g) => (
        <OpenRow key={g.from} head={<><Title>{g.title}</Title><span className="small">Bought from {formatDate(g.from)} to {formatDate(g.to)}</span></>} side={<Result verdict="Needs officer decision" />}>
          <p>The old rules allow it. The new rules start on {formatDate(NEW_RULES_START)} and do not say what applies. The rule: {g.says}</p>
          <Control texts={[g.control]} />
          <Question number={g.question} />
          <div className="stack" style={{ gap: 4 }}><b>Source</b><SourceLines sources={g.sources} /></div>
        </OpenRow>
      )) : <p style={TEXT}>None found within these limits.</p>}

      <Sub>Rules that disagree</Sub>
      {between.map((c) => (
        <OpenRow key={c.question} head={<><Title>{c.rules.map((r) => r.name).join(" and ")}</Title><span className="small">{c.when}</span></>} side={<Result verdict="Needs officer decision" />}>
          <p>One source bans this. The other leaves it out of the ban.</p>
          <Control texts={OPEN_QUESTIONS.filter((q) => q.number === c.question).map((q) => q.choice)} />
          <Question number={c.question} />
          <div className="stack" style={{ gap: 4 }}><b>Source</b><SourceLines sources={c.sources} /></div>
        </OpenRow>
      ))}
      {readings.map((r) => (
        <OpenRow key={r.id} head={<><Title>{r.title}</Title><span className="small">{r.first} or {r.second}</span></>} side={<Result verdict="Needs officer decision" />}>
          <p><b>One reading:</b> {r.first}. <b>The other:</b> {r.basis}.</p>
          <Control texts={["Plan for the date that comes first. It meets both readings."]} />
          {r.questions.map((q) => <Question key={q} number={q} />)}
          <div className="stack" style={{ gap: 4 }}><b>Source</b><SourceLines sources={r.sources} /></div>
        </OpenRow>
      ))}
      {between.length + readings.length ? null : <p style={TEXT}>None found within these limits.</p>}

      <Group title="Rules of Rule Replay and the Stop button that no search tries" count={notCovered.rules.length}>
        <ul className="stack" style={{ ...LIST, ...TEXT }}>{notCovered.rules.map((n) => <li key={n}>{n}</li>)}</ul>
      </Group>

      <Group title="Other unclear wording" count={questions.length}>
        <p style={TEXT}>Until the officer decides, we follow the stricter reading. That is the suggested control.</p>
        <Unclear questions={questions} />
      </Group>
    </>
  );
}

export function LoopholeSection({ found, pms, aif }: { found: PageFindings; pms: boolean; aif: boolean }) {
  const { notCovered } = found;
  return (
    <Section id="gaps" title="Loophole finder" hint="Can someone follow the words of a rule and still defeat its purpose? The search tries many made-up cases on the same rules and lists the ones that pass.">
      <p style={TEXT}><b>This is for closing gaps. It is not advice on avoiding rules.</b></p>
      {pms ? <ForPms found={found} /> : null}
      {aif ? <ForAif found={found.aif} /> : null}

      <Sub>What this search does not cover yet</Sub>
      {notCovered.approved.length ? (
        <>
          <p style={TEXT}>These rules were approved on the New Rules page. The search does not use them, so check them yourself:</p>
          <ul className="stack" style={{ ...LIST, ...TEXT }}>
            {notCovered.approved.map((a) => (
              <li key={a.title + a.startsOn}><b>{a.title}</b>, from {formatDate(a.startsOn)}. Not covered yet.{a.old.length ? ` The results above still use the older rule: ${a.old.join("; ")}.` : ""}</li>
            ))}
          </ul>
        </>
      ) : <p style={TEXT}>No rule is approved on the New Rules page now. When one is, it is listed here, because this search does not use it.</p>}
    </Section>
  );
}
