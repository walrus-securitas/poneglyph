/* In the demo, a rule that was approved is demo data, and every page says so.
   demo/start.mjs sets NEXT_PUBLIC_DEMO. Nothing else does. */
import type { CalendarItem } from "@/lib/compliance-calendar/types";

export const APPROVED_STATUS = "Drafted by AI, approved by the officer";
export const DEMO_DATA = "Demo data";
export const inDemo = () => process.env.NEXT_PUBLIC_DEMO === "1";

/** It came from the New Rules page. */
export const wasApproved = (i: Pick<CalendarItem, "status">) => i.status === APPROVED_STATUS;
export const isDemoData = (i: Pick<CalendarItem, "status">) => inDemo() && wasApproved(i);
/** The title, with the mark where there is no room for a label. */
export const markedTitle = (i: Pick<CalendarItem, "status" | "title">) => (isDemoData(i) ? `${i.title} (${DEMO_DATA})` : i.title);
