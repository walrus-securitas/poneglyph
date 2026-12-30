/* One question to the AI program named in settings.json. It is started without
   a shell, in an empty folder, and the document goes in on standard input. */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";
import type { AiSettings } from "./types";

/** The program itself. On Windows an npm command is a small .cmd file that names it. */
function locate(command: string): { file: string; first: string[] } {
  if (isAbsolute(command)) return { file: command, first: [] };
  for (const dir of (process.env.PATH ?? "").split(delimiter).filter(Boolean)) {
    if (process.platform !== "win32") {
      if (existsSync(join(dir, command))) return { file: join(dir, command), first: [] };
      continue;
    }
    if (existsSync(join(dir, `${command}.exe`))) return { file: join(dir, `${command}.exe`), first: [] };
    const shim = join(dir, `${command}.cmd`);
    const target = existsSync(shim) ? readFileSync(shim, "utf8").match(/%dp0%\\([^"%]+\.(?:exe|c?js))/i)?.[1] : null;
    if (target) return target.endsWith("exe") ? { file: join(dir, target), first: [] } : { file: process.execPath, first: [join(dir, target)] };
  }
  throw new Error(`"${command}" is not installed, or not on the PATH.`);
}

/** A session of Claude Code sets these for itself. A new one must not see them. */
const OWN = /^(?:CLAUDECODE|CLAUDE_CODE_|CLAUDE_EFFORT|CLAUDE_AGENT)/;

const short = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 300);

/** Claude Code wraps its answer in JSON. Another program may just print it. */
function unwrap(out: string): { text: string; failed: boolean } {
  try {
    const j = JSON.parse(out) as { result?: unknown; is_error?: unknown };
    if (typeof j.result === "string") return { text: j.result, failed: j.is_error === true };
  } catch { /* not wrapped */ }
  return { text: out, failed: false };
}

export function ask(ai: AiSettings, instructions: string, input: string): Promise<string> {
  const { file, first } = locate(ai.command);
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !OWN.test(k))), ...ai.env } as NodeJS.ProcessEnv;
  const dir = mkdtempSync(join(tmpdir(), "new-rules-ai-"));
  return new Promise<string>((done, fail) => {
    const child = spawn(file, [...first, ...ai.args.map((a) => a.replace("{instructions}", () => instructions))], { cwd: dir, env, windowsHide: true, stdio: "pipe" });
    let [out, err, late] = ["", "", false];
    const timer = setTimeout(() => { late = true; child.kill(); }, ai.timeoutMinutes * 60_000);
    child.stdout.setEncoding("utf8").on("data", (d: string) => { out += d; });
    child.stderr.setEncoding("utf8").on("data", (d: string) => { err += d; });
    child.stdin.on("error", () => { /* it stopped before reading everything. The exit says why */ });
    child.on("error", (e) => { clearTimeout(timer); fail(new Error(`${ai.name} did not start: ${e.message}`)); });
    child.on("close", (code) => {
      clearTimeout(timer);
      const { text, failed } = unwrap(out);
      if (late) fail(new Error(`${ai.name} gave no answer in ${ai.timeoutMinutes} ${ai.timeoutMinutes === 1 ? "minute" : "minutes"}.`));
      else if (failed || code !== 0) fail(new Error(`${ai.name} stopped: ${short(text || err) || `exit code ${code}`}`));
      else if (!text.trim()) fail(new Error(`${ai.name} gave an empty answer.`));
      else done(text);
    });
    child.stdin.end(input);
  }).finally(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
}
