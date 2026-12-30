/* Starts the demo:  node demo/start.mjs
   Says READY with the address, or what is wrong and what to do. Ctrl+C stops it.
   It first clears what was approved or marked done in the demo before.
   It uses its own records in helper-data/demo, never the real approvals. */
import { existsSync, mkdirSync, writeFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";

const say = (what, text) => console.log(`${what.padEnd(10)}${text}`);
const fail = (text) => { console.error(`\nNOT READY. ${text}\n`); process.exit(1); };

const LEAST_NODE = 20;
if (Number(process.versions.node.split(".")[0]) < LEAST_NODE) fail(`This needs Node.js ${LEAST_NODE} or newer. You have ${process.versions.node}.`);
const { bundle, clearDemo, demoData, readSettings, root, startBoth, takenPorts } = await import("../helper/run.mjs").catch(() => fail("The project's packages are missing. Run: npm install"));
if (!existsSync(join(root, "node_modules", "next"))) fail("The project's packages are missing. Run: npm install");

const settings = readSettings();
const taken = await takenPorts(settings);
if (taken.length) fail(`${taken.length > 1 ? `Ports ${taken.join(" and ")} are` : `Port ${taken[0]} is`} in use. The demo may be running already: look for its window and press Ctrl+C there. Then try again.`);

console.log("\nStarting the demo. This takes one to two minutes.\n");
clearDemo();
mkdirSync(demoData, { recursive: true });
/* the pages read this file, and may start before the helper */
writeFileSync(join(demoData, "approved-rules.json"), "[]\n");
const log = join(demoData, "log.txt");
writeFileSync(log, "");
const [main, ai] = [await bundle("main"), await bundle("ai")];
const { helper, stop } = startBoth(settings, main, { demo: true, quiet: (d) => appendFileSync(log, d) });
process.on("exit", (code) => { if (code) console.error(`\nThe demo has stopped. What the programs said is in ${log}\n`); });

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
/** Tries again until it works, or gives null when the time is over. */
async function until(seconds, run) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await pause(500)) {
    try { const got = await run(); if (got) return got; } catch { /* not there yet */ }
  }
  return null;
}
const state = async () => (await fetch(`${helper}/state`, { headers: { origin: settings.page } })).json();
const stopWith = (text) => { console.error(`\nNOT READY. ${text}\nWhat the programs said is in ${log}\n`); stop(1); };

/* each page is opened once now, so that nothing is slow in front of people */
const PAGES = ["compliance-calendar", "compliance-brief", "new-rules", "rule-lab", "documents-covered", "dashboard"];
const pages = (async () => {
  for (const p of PAGES) {
    const ok = await until(90, async () => (await fetch(`${settings.page}/${p}/`)).ok);
    if (!ok) return stopWith(`The page /${p}/ does not open.`);
  }
  say("Pages", `ok, ${PAGES.length} opened`);
})();
const aiWorks = import(ai).then((m) => m.ask({ ...settings.ai, timeoutMinutes: 1 }, "Answer with one word.", "Say: ready")).then(() => null, (e) => e.message);
const lists = (async () => {
  if (!(await until(60, state))) return stopWith("The helper does not answer.");
  return until(180, async () => { const s = await state(); return s.lastCheck && !s.busy ? s.sources : null; });
})();

const [aiProblem, sources] = await Promise.all([aiWorks, lists, pages]);
const web = sources?.filter((s) => /documents listed/.test(s.text)).length ?? 0;
const all = settings.lists.length + 1;
const online = web > 0;
say("Internet", online ? `ok, ${web} of ${all} official lists opened` : sources ? "NO. SEBI's site cannot be reached" : "slow. The first check is still running");
say("AI", aiProblem ? `NO. ${aiProblem}` : "ok, it answers");
say("Records", "reset, the demo's own. Real approvals are not touched");
if (!online || aiProblem) say("Note", "on the New Rules page, use \"Show the recorded test\"");
console.log(`\nREADY. Open ${settings.page}/compliance-calendar/\nPress Ctrl+C here to stop.\n`);
