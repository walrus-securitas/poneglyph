"use client";

import { useEffect, useState } from "react";
import { PageHead } from "@/components/ui";
import { answerTo } from "@/lib/compliance-calendar/engine";
import { FIRM_QUESTIONS } from "@/lib/compliance-calendar/firm-questions";
import type { PageFindings } from "@/lib/rule-lab/finder";
import { setAnswer, useAnswers } from "../compliance-calendar/answers";
import { Group } from "../compliance-calendar/Group";
import { inputStyle } from "../compliance-calendar/inputStyle";
import { LoopholeSection } from "./Loopholes";
import { ReplaySection } from "./Replay";
import { StopSection } from "./StopButton";
import { LINK, LIST, TEXT } from "./parts";

const PARTS = [
  { id: "replay", name: "Rule Replay", asks: "What would new rules have done to past cases?" },
  { id: "stop", name: "Stop button", asks: "Should this action go ahead?" },
  { id: "gaps", name: "Loophole finder", asks: "Can someone keep the words of a rule and miss its purpose?" },
] as const;
type PartId = (typeof PARTS)[number]["id"];
const partIn = (hash: string): PartId | null => PARTS.find((p) => `#${p.id}` === hash)?.id ?? null;

const BUSINESSES = FIRM_QUESTIONS.filter((q) => q.id === "runs-pms" || q.id === "runs-aif");

export function RuleLab({ found }: { found: PageFindings }) {
  const answers = useAnswers();
  /* one tool at a time. The address keeps it, so a link can open the right one */
  const [part, setPart] = useState<PartId>("replay");
  useEffect(() => {
    const read = () => { const p = partIn(location.hash); if (p) setPart(p); };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const pick = (id: PartId) => { setPart(id); history.replaceState(null, "", `#${id}`); };
  const [pms, aif] = [answerTo("runs-pms", answers) !== "no", answerTo("runs-aif", answers) !== "no"];
  return (
    <>
      <PageHead eyebrow="Sample firm (made up)" title={<>Rule <span className="accent grad">Lab</span></>} />
      <div className="stack" style={{ gap: 4, margin: "-14px 0 28px", fontSize: 14, lineHeight: 1.55 }}>
        <p><b>Draft. Not legal advice. Needs compliance officer review before use.</b></p>
        <p>Sample data only. Nothing you enter is saved or sent. The rules, dates, holiday list and sources are the same as in the <a href="/compliance-calendar/" style={LINK}>Compliance Calendar</a>.</p>
        <div className="row wrap" style={{ gap: "6px 24px", marginTop: 8 }}>
          {BUSINESSES.map((q) => (
            <span key={q.id} className="row wrap" style={{ gap: "6px 10px" }}>
              <label htmlFor={`lab-${q.id}`} style={{ fontWeight: 600 }}>{q.question}</label>
              <select id={`lab-${q.id}`} value={answerTo(q.id, answers)} style={{ ...inputStyle, minWidth: 0 }} onChange={(e) => setAnswer(q.id, e.target.value)}>
                {q.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </span>
          ))}
        </div>
      </div>
      {aif ? (
        <div style={{ marginBottom: 28 }}><Group title="AIF duties without an automatic check" count={found.aif.unchecked.length}>
          <p style={TEXT}>Each part below now has some AIF checks too. They cover only {found.aif.duties - found.aif.unchecked.length} of the {found.aif.duties} AIF duties, the ones where a mistake costs most. Check these yourself, with the steps in the <a href="/compliance-calendar/" style={LINK}>Compliance Calendar</a>:</p>
          <ul className="stack" style={{ ...LIST, ...TEXT }}>{found.aif.unchecked.map((t) => <li key={t}>{t}</li>)}</ul>
        </Group></div>
      ) : null}
      {pms || aif ? (
        <>
          <div role="group" aria-label="Tools" className="grid cols-3" style={{ gap: 12, marginBottom: 32 }}>
            {PARTS.map((p) => (
              <button key={p.id} type="button" className="panel tool" aria-pressed={part === p.id} onClick={() => pick(p.id)}>
                <b style={{ fontSize: 16 }}>{p.name}</b><span className="small">{p.asks}</span>
              </button>
            ))}
          </div>
          <div hidden={part !== "replay"}><ReplaySection pms={pms} aif={aif} /></div>
          {/* a new firm starts with an empty form, so no answer of the old one stays */}
          <div hidden={part !== "stop"}><StopSection key={`${pms} ${aif}`} pms={pms} aif={aif} /></div>
          <div hidden={part !== "gaps"}><LoopholeSection found={found} pms={pms} aif={aif} /></div>
        </>
      ) : <p style={TEXT}><b>You said that you run neither a PMS nor an AIF, so there is nothing to check.</b></p>}
    </>
  );
}
