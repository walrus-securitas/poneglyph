/* Puts the demo back to its clean start:  node demo/reset.mjs
   Deletes only helper-data/demo. The real records and approvals stay as they are. */
import { clearDemo, readSettings, takenPorts } from "../helper/run.mjs";

const settings = readSettings();
if ((await takenPorts(settings)).includes(settings.port)) {
  console.error("\nNOT RESET. The demo is running. Press Ctrl+C in its window, then run this again.\n");
  process.exit(1);
}
const there = clearDemo();
console.log(`\nRESET. ${there ? "The demo's records are cleared." : "The demo was clean already."} Real approvals were not touched.\nStart it with: node demo/start.mjs\n`);
