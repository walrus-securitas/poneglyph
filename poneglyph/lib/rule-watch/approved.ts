/* New rules: what the officer has approved. The helper writes the JSON file.
   An empty list means that nothing was approved yet. In the demo, next.config.ts
   puts the demo's own list in its place. */
import { toCalendar } from "./publish";
import saved from "@/lib/rule-watch/approved-rules.json";
import type { ApprovedDocument } from "./types";

export const APPROVED = toCalendar(saved as unknown as readonly ApprovedDocument[]);
