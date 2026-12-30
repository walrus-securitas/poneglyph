/* Starts the page and its helper together:  node helper/start.mjs
   Then open the address that it prints. Ctrl+C stops both.
   This uses the real records. For a demo, use demo/start.mjs. */
import { bundle, readSettings, startBoth, takenPorts } from "./run.mjs";

const settings = readSettings();
const [taken] = await takenPorts(settings);
if (taken) {
  console.error(`Port ${taken} is in use. Close the other program, or change the port in helper-data/settings.json.`);
  process.exit(1);
}
startBoth(settings, await bundle("main"));
console.log(`\nOpen ${settings.page}/new-rules/\n`);
