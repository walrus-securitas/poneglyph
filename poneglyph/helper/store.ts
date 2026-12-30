/* The helper's records, in helper-data. Written whole and then renamed, so a
   stop in the middle leaves the last good file. */
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { State } from "./types";

export const EMPTY: State = { items: [], already: [], before: null, lastCheck: null, lastGood: null, sources: [], held: {} };

/** OneDrive and virus scanners can hold a file for a moment. */
function patiently(act: () => void) {
  for (let tries = 0; ; tries++) {
    try { return act(); } catch (e) {
      if (tries >= 20 || !["EBUSY", "EPERM", "EACCES"].includes((e as { code?: string }).code ?? "")) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  }
}

export function writeWhole(path: string, text: string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(`${path}.tmp`, text);
  patiently(() => renameSync(`${path}.tmp`, path));
}

/** The last good file, kept beside the new one. */
export const keepCopy = (path: string) => { if (existsSync(path)) patiently(() => copyFileSync(path, `${path}.bak`)); };

export function saveState(path: string, state: State) {
  keepCopy(path);
  writeWhole(path, JSON.stringify(state, null, 1));
}

/** Never starts empty when there is a record that cannot be read: that would lose decisions. */
export function loadState(path: string): State {
  const read = (p: string): State | null => {
    try { return { ...EMPTY, ...(JSON.parse(readFileSync(p, "utf8")) as State) }; } catch { return null; }
  };
  if (!existsSync(path) && !existsSync(`${path}.bak`)) return EMPTY;
  const state = read(path) ?? read(`${path}.bak`);
  if (!state) throw new Error(`The records in ${path} cannot be read. Move the file away to start again.`);
  return state;
}
