/* Starts the page and its helper. Used by helper/start.mjs and demo/start.mjs. */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { basename, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const data = join(root, "helper-data");
export const demoData = join(data, "demo");

/** Deletes the demo's records, and nothing else. True when there were any. */
export function clearDemo() {
  /* a second look, because this deletes a folder */
  if (basename(demoData) !== "demo" || basename(dirname(demoData)) !== "helper-data") throw new Error(`Not the demo's folder: ${demoData}`);
  const there = existsSync(demoData);
  rmSync(demoData, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  return there;
}

export function readSettings() {
  const read = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : {});
  const [base, own] = [read(join(root, "helper", "settings.json")), read(join(data, "settings.json"))];
  return { ...base, ...own, ai: { ...base.ai, ...own.ai } };
}

const free = (port, host) => new Promise((done) => {
  const s = createServer().once("error", () => done(false)).once("listening", () => s.close(() => done(true)));
  s.listen(port, host);
});
/** The ports that another program uses now. */
export async function takenPorts(settings) {
  const page = new URL(settings.page);
  const taken = [];
  for (const [port, host] of [[Number(page.port), page.hostname], [settings.port, "127.0.0.1"]]) if (!(await free(port, host))) taken.push(port);
  return taken;
}

/** Puts one TypeScript file of the helper together, and gives its address. */
export async function bundle(name) {
  const run = join(data, "run");
  mkdirSync(run, { recursive: true });
  /* the records and saved files stay on this computer */
  writeFileSync(join(data, ".gitignore"), "*\n");
  const out = join(run, `${name}.mjs`);
  await build({
    entryPoints: [join(root, "helper", `${name}.ts`)],
    outfile: out, bundle: true, platform: "node", format: "esm",
    external: ["esbuild"], tsconfig: join(root, "tsconfig.json"), logLevel: "error",
  });
  return pathToFileURL(out).href;
}

/** Starts both. When one stops, or on Ctrl+C, the other stops too. `quiet`: what they print goes to this function. */
export function startBoth(settings, main, { demo = false, quiet = null } = {}) {
  const page = new URL(settings.page);
  const start = (args, env = {}) => {
    const c = spawn(process.execPath, args, { cwd: root, stdio: quiet ? ["ignore", "pipe", "pipe"] : "inherit", env: { ...process.env, ...env } });
    if (quiet) for (const s of [c.stdout, c.stderr]) s.setEncoding("utf8").on("data", quiet);
    return c;
  };
  const helper = `http://127.0.0.1:${settings.port}`;
  const children = [
    start(["--input-type=module", "-e", `const m = await import(${JSON.stringify(main)}); await m.main(${JSON.stringify(root)}, ${demo});`], demo ? { NEXT_PUBLIC_DEMO: "1" } : {}),
    start([join(root, "node_modules", "next", "dist", "bin", "next"), "dev", "-H", page.hostname, "-p", page.port], { NEXT_PUBLIC_RULES_HELPER: helper, ...(demo ? { NEXT_PUBLIC_DEMO: "1", DEMO_APPROVALS: "./helper-data/demo/approved-rules.json" } : {}) }),
  ];
  let stopping = false;
  function stop(code) {
    if (stopping) return;
    stopping = true;
    for (const c of children) {
      if (c.exitCode !== null) continue;
      if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" });
      else c.kill();
    }
    process.exit(code);
  }
  for (const c of children) c.on("exit", (code) => stop(code ?? 1));
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => stop(0));
  return { helper, stop };
}
