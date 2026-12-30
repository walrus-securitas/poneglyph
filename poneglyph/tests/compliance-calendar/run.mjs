/* Runs the Compliance Calendar tests: node tests/compliance-calendar/run.mjs
   With a word after it, only the files with that word in their name.
   Node cannot load this repo's TypeScript imports by itself, so the esbuild
   already in node_modules bundles each test into a temporary folder outside
   the project. Node's own test runner then runs them. */
import { build } from "esbuild";
import { esbuildFromHere, withoutApprovals } from "./without-approvals.mjs";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const out = mkdtempSync(join(tmpdir(), "compliance-calendar-tests-"));
let status = 1;

try {
  const names = readdirSync(here).filter((f) => f.endsWith(".test.ts") && f.includes(process.argv[2] ?? ""));
  await build({
    entryPoints: names.map((f) => join(here, f)),
    outdir: out,
    outExtension: { ".js": ".mjs" },
    bundle: true,
    platform: "node",
    format: "esm",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    /* react-dom's server build still asks for Node's own modules with require */
    banner: { js: 'import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);' },
    plugins: [withoutApprovals, esbuildFromHere],
    tsconfig: join(root, "tsconfig.json"),
    logLevel: "error",
  });
  const files = names.map((f) => join(out, f.replace(/\.ts$/, ".mjs")));
  const run = spawnSync(process.execPath, ["--test", "--test-reporter=spec", ...files], {
    stdio: "inherit",
    env: { ...process.env, CALENDAR_ROOT: root },
  });
  status = run.status ?? 1;
} catch {
  status = 1;
} finally {
  rmSync(out, { recursive: true, force: true });
}
process.exit(status);
