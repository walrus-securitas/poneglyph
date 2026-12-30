/* New rules: what each button does to a document's record. Pure functions. Every
   decision keeps who, when and why, and nothing is ever taken out of the history. */
import { checkDuty, readDuty, type CheckAgainst } from "./draft";
import { itemIdOf } from "./publish";
import type { Action, Decision, Proposal, WatchItem } from "./types";

/** A decision that cannot be taken. `stale`: the page showed an older state. */
export class Refusal extends Error {
  constructor(message: string, readonly stale = false) { super(message); }
}

const NAME = { least: 2, most: 80 };
const REASON = { least: 3, most: 1000 };

const said = (v: unknown, { least, most }: { least: number; most: number }, what: string): string => {
  const s = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
  if (s.length < least) throw new Refusal(`Give ${what}.`);
  return s.slice(0, most);
};

export interface Moment {
  /** ISO time */
  at: string;
  /** the day in India */
  today: string;
}

type OnProposal = Extract<Action, { proposal: string }>;
type OnDocument = Exclude<Action, OnProposal>;

/** `against` is null when the text of the document is not there to check an edit. */
export function decide(items: readonly WatchItem[], a: Action, now: Moment, against: CheckAgainst | null): WatchItem {
  const item = items.find((i) => i.id === a.item);
  if (!item) throw new Refusal("This document is not in the list.", true);
  const entry = (what: string): Decision => ({ what, by: said(a.by, NAME, "your name"), at: now.at, why: said(a.why, REASON, "a reason") });
  return "proposal" in a ? onProposal(items, item, a, now, against, entry) : onDocument(item, a, entry);
}

function onProposal(items: readonly WatchItem[], item: WatchItem, a: OnProposal, now: Moment, against: CheckAgainst | null, entry: (what: string) => Decision): WatchItem {
  const p = item.proposals.find((x) => x.id === a.proposal);
  if (!p) throw new Refusal("This draft is not in the list.", true);
  if (p.rev !== a.rev) throw new Refusal("This draft has changed since the page loaded it. Look at it again.", true);
  if (item.stage === "Closed") throw new Refusal("The document is closed. Open it again first.");
  const put = (next: Partial<Proposal>, what: string): WatchItem => ({
    ...item,
    proposals: item.proposals.map((x) => (x === p ? { ...p, ...next, rev: p.rev + 1, history: [...p.history, entry(what)] } : x)),
  });
  const before = [...p.before, { next: p.next, check: p.check, state: p.state, approvedOn: p.approvedOn }];

  if (a.do === "undo") {
    const last = p.before.at(-1);
    if (!last) throw new Refusal("There is nothing to undo.");
    if (p.state === "Approved") {
      const id = itemIdOf(item, p);
      const later = items.flatMap((i) => i.proposals.filter((x) => x.state === "Approved" && x.old?.id === id));
      if (later.length) throw new Refusal(`"${later[0].next.title}" was approved later and changes this duty. Undo that one first.`);
    }
    return put({ ...last, before: p.before.slice(0, -1) }, `Undo: ${p.state === "Waiting" ? "the edit" : p.state.toLowerCase()}`);
  }
  if (p.state !== "Waiting") throw new Refusal(`It is already ${p.state.toLowerCase()}. Undo that first.`);
  if (a.do === "approve") return put({ state: "Approved", approvedOn: now.today, before }, "Approved");
  if (a.do === "reject") return put({ state: "Rejected", before }, "Rejected");
  if (a.do !== "edit") throw new Refusal("The helper does not know this action.");

  if (!against) throw new Refusal("The saved text of this document is missing, so an edit cannot be checked against it.");
  const result = checkDuty(readDuty(a.next as unknown as Record<string, unknown>), against);
  if ("refused" in result) throw new Refusal(result.refused);
  return put({ next: { ...result.next, older: p.next.older }, check: result.check, before }, "Edited");
}

function onDocument(item: WatchItem, a: OnDocument, entry: (what: string) => Decision): WatchItem {
  const put = (next: Partial<WatchItem>, what: string): WatchItem => ({ ...item, ...next, history: [...item.history, entry(what)] });
  if (a.do === "reopen") {
    if (item.stage !== "Closed") throw new Refusal("It is not closed.", true);
    return put({ stage: item.closedFrom ?? "For the officer", closedFrom: null }, "Opened again");
  }
  if (item.stage === "Closed") throw new Refusal("It is closed. Open it again first.", true);
  if (a.do === "close") {
    if (item.proposals.some((p) => p.state === "Approved")) throw new Refusal("Some of its duties are approved. Undo them first.");
    return put({ stage: "Closed", closedFrom: item.stage === "To draft" ? "For the officer" : item.stage }, "Closed");
  }
  if (a.do === "draft") {
    if (item.stage !== "For the officer") throw new Refusal("It is already being drafted, or is drafted.", true);
    if (item.file?.state !== "Text") throw new Refusal("We have no text of this document, so nothing can be drafted or checked.");
    return put({ stage: "To draft", problem: null }, "Sent for drafting");
  }
  if (a.do !== "retry") throw new Refusal("The helper does not know this action.");
  if (item.proposals.some((p) => p.history.length)) throw new Refusal("Decisions were already taken on its drafts, so it is not read again.");
  return put({ stage: "To read", problem: null, proposals: [], draft: null, warnings: [] }, "Read again");
}
