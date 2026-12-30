/* Loads the calendar with the given approved rules. Throws when they would
   break a page, so a bad approval is refused before it is saved. */
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import type { ApprovedDocument } from "@/lib/rule-watch/types";
import type { CalendarFacts } from "./types";

export async function loadCalendar(root: string, dir: string, approved: readonly ApprovedDocument[]): Promise<CalendarFacts> {
  const file = join(dir, `calendar-${randomUUID()}.mjs`);
  try {
    await build({
      entryPoints: [join(root, "helper", "bridge.ts")],
      outfile: file,
      bundle: true,
      platform: "node",
      format: "esm",
      tsconfig: join(root, "tsconfig.json"),
      logLevel: "silent",
      plugins: [{ name: "approved", setup: (b) => { b.onLoad({ filter: /[\\/]approved-rules\.json$/ }, () => ({ contents: JSON.stringify(approved), loader: "json" })); } }],
    });
    return ((await import(pathToFileURL(file).href)) as { facts: CalendarFacts }).facts;
  } finally {
    rmSync(file, { force: true });
  }
}
