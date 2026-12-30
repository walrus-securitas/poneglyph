/* Saving an official file, and getting its text. A saved file is never changed:
   its name holds the first part of its hash. */
import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { cleanText, pagesOf } from "@/lib/rule-watch/text";
import type { SavedFile } from "@/lib/rule-watch/types";

const run = promisify(execFile);
export const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");

/** pdftotext comes with Git for Windows. Elsewhere it must be installed. */
let tool: string | null = null;
function pdftotext(): string {
  if (tool) return tool;
  const beside = (() => {
    try {
      const at = execFileSync("git", ["--exec-path"], { encoding: "utf8", windowsHide: true }).trim();
      return join(at, "..", "..", "bin", "pdftotext.exe");
    } catch { return ""; }
  })();
  return (tool = beside && existsSync(beside) ? beside : "pdftotext");
}

/** A page with fewer letters than this may be a picture. */
const FEW_LETTERS = 40;
const letters = (s: string) => s.replace(/[^\p{L}]/gu, "").length;

export const nameOf = (id: string, sha: string) => `${id}-${sha.slice(0, 8)}`;

/** The text of a saved file, or null when we do not have it. */
export function savedText(dir: string, id: string, sha: string): string | null {
  const at = join(dir, `${nameOf(id, sha)}.txt`);
  return existsSync(at) ? cleanText(readFileSync(at, "utf8")) : null;
}

export async function saveFile(dir: string, id: string, url: string, bytes: Buffer, savedAt: string): Promise<{ file: SavedFile; text: string | null }> {
  mkdirSync(dir, { recursive: true });
  const sha = sha256(bytes);
  const isPdf = bytes.subarray(0, 1024).includes("%PDF-");
  const base = join(dir, nameOf(id, sha));
  writeFileSync(`${base}.${isPdf ? "pdf" : "bin"}`, bytes);
  const file: SavedFile = { url, name: `${nameOf(id, sha)}.${isPdf ? "pdf" : "bin"}`, sha256: sha, textSha256: "", bytes: bytes.length, savedAt, pages: 0, emptyPages: 0, state: "Unreadable" };
  if (!isPdf) return { file, text: null };
  try {
    await run(pdftotext(), ["-enc", "UTF-8", `${base}.pdf`, `${base}.txt`], { timeout: 120_000, windowsHide: true });
  } catch (e) {
    if ((e as { code?: string }).code === "ENOENT") throw new Error("The tool that reads PDF files (pdftotext) was not found. It comes with Git for Windows.");
    return { file, text: null };
  }
  const raw = readFileSync(`${base}.txt`, "utf8");
  const pages = pagesOf(raw);
  const emptyPages = pages.filter((p) => letters(p) < FEW_LETTERS).length;
  const text = cleanText(raw);
  /* fonts without a letter table give text that is no language at all */
  const words = text.match(/\b(?:the|of|and|to|in|shall)\b/gi)?.length ?? 0;
  const state = emptyPages * 2 >= pages.length ? "Scan" : words < pages.length ? "Unreadable" : "Text";
  return { file: { ...file, textSha256: sha256(text), pages: pages.length, emptyPages, state }, text: state === "Text" ? text : null };
}
