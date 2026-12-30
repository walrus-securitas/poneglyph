/* Compliance Calendar: every item, by topic and in one list. The RAW lists are
   as typed in the data files. The others are ready to show. */
import { AIF_CONDUCT, AIF_INVESTORS } from "./aif-firm";
import { AIF_INVESTING } from "./aif-investing";
import { AIF_REPORTS } from "./aif-reports";
import { AIF_SCHEMES } from "./aif-schemes";
import { withAif } from "./aif-shared";
import { AML_ITEMS } from "./aml";
import { CONDUCT_ITEMS } from "./conduct";
import { CYBER_ITEMS } from "./cyber";
import { CYBER_RULES } from "./cyber-rules";
import { EVENT_ITEMS } from "./events";
import { FATCA_ITEMS } from "./fatca";
import { CLIENT_ITEMS, FIRM_ITEMS } from "./firm-and-clients";
import { KYC_ITEMS } from "./kyc";
import { NEW_RULES } from "./new-rules";
import { prepareItems } from "./prepare";
import { REGULAR_FILINGS } from "./regular-filings";
import { APPROVED } from "@/lib/rule-watch/approved";
import type { CalendarAdditions } from "@/lib/rule-watch/publish";
import type { CalendarItem, RawItem, Topic } from "./types";

const TYPED_TOPICS: readonly Topic<RawItem>[] = [
  { title: "PMS filings and duties", items: REGULAR_FILINGS },
  { title: "Complaints, clients and changes at the firm", items: [...EVENT_ITEMS, ...FIRM_ITEMS] },
  { title: "Client money, investments and fees", items: CLIENT_ITEMS },
  { title: "Staff, conduct and outside firms", items: CONDUCT_ITEMS },
  { title: "Client KYC", items: KYC_ITEMS },
  { title: "Money laundering", items: AML_ITEMS },
  { title: "Tax reporting (FATCA and CRS)", items: FATCA_ITEMS },
  { title: "Cyber security", items: [...CYBER_ITEMS, ...CYBER_RULES] },
  { title: "2026 Regulations and advertisement code", items: NEW_RULES },
  { title: "AIF reports and filings", items: AIF_REPORTS },
  { title: "AIF: launching, changing and closing a scheme", items: AIF_SCHEMES },
  { title: "AIF investments, borrowing and leverage", items: AIF_INVESTING },
  { title: "AIF investors, units and fees", items: AIF_INVESTORS },
  { title: "AIF people, conduct and records", items: AIF_CONDUCT },
  ...(APPROVED.items.length ? [{ title: "Approved on the New Rules page", items: APPROVED.items }] : []),
];

export const RAW_TOPICS = TYPED_TOPICS.map((t) => ({ ...t, items: withAif(t.items) }));

export const RAW_ITEMS: readonly RawItem[] = RAW_TOPICS.flatMap((t) => t.items);

/** A duty that SEBI ended stays in the list until its last day. */
export function withEnded(items: readonly CalendarItem[], ended: CalendarAdditions["ended"]): CalendarItem[] {
  return items.map((i) => {
    const e = ended.find((x) => x.id === i.id);
    return e ? { ...i, endsOn: e.endsOn, endedBy: e.source } : i;
  });
}

export const ALL_ITEMS: readonly CalendarItem[] = withEnded(prepareItems(RAW_ITEMS), APPROVED.ended);

const byId = new Map(ALL_ITEMS.map((i) => [i.id, i]));
export const TOPICS: readonly Topic[] = RAW_TOPICS.map((t) => ({ title: t.title, items: t.items.map((i) => byId.get(i.id)!) }));
