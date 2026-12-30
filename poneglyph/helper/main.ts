/* The helper's server. It listens on this computer only (127.0.0.1) and answers
   only the page named in settings.json. It is not part of the website. */
import { existsSync, readFileSync } from "node:fs";
import { createServer, type IncomingMessage } from "node:http";
import { join } from "node:path";
import { Refusal } from "@/lib/rule-watch/decide";
import type { Action } from "@/lib/rule-watch/types";
import type { Settings } from "./types";
import { DemoCalendar, setUpDemo } from "./demo";
import { DoneBook } from "./done";
import { Replay } from "./replay";
import { Watcher } from "./watcher";

const MOST_BYTES = 200_000;

async function bodyOf(q: IncomingMessage): Promise<unknown> {
  if (!/^application\/json\b/.test(q.headers["content-type"] ?? "")) throw new Refusal("Only JSON is accepted.");
  let text = "";
  for await (const part of q.setEncoding("utf8")) {
    text += part;
    if (text.length > MOST_BYTES) throw new Refusal("The request is too large.");
  }
  try { return JSON.parse(text); } catch { throw new Refusal("The request is not proper JSON."); }
}

export function serve(s: Settings, w: Watcher, test: Replay, done: DoneBook, demo: DemoCalendar | null = null) {
  const view = () => ({ ...w.view(), replay: test.view() });
  const server = createServer(async (q, r) => {
    const send = (status: number, body?: unknown) => {
      r.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      r.end(body === undefined ? undefined : JSON.stringify(body));
    };
    const { port } = server.address() as { port: number };
    /* another website cannot fake its Origin, and a made-up host name fails here */
    if (q.headers.host !== `127.0.0.1:${port}` || q.headers.origin !== s.page) return send(403, { error: "This helper answers only its own page." });
    r.setHeader("access-control-allow-origin", s.page);
    r.setHeader("vary", "origin");
    if (q.method === "OPTIONS") {
      r.setHeader("access-control-allow-methods", "GET, POST");
      r.setHeader("access-control-allow-headers", "content-type");
      r.setHeader("access-control-allow-private-network", "true");
      return send(204);
    }
    try {
      if (q.method === "GET" && q.url === "/state") return send(200, view());
      if (q.method === "GET" && q.url === "/done") return send(200, done.view());
      if (q.method === "POST" && q.url === "/done") { done.add(await bodyOf(q)); return send(200, done.view()); }
      if (q.method === "POST" && q.url === "/check") { await bodyOf(q); void w.work(true); return send(200, view()); }
      if (q.method === "POST" && q.url === "/replay") {
        await test.start(((await bodyOf(q)) as { recorded?: unknown }).recorded === true);
        return send(200, view());
      }
      if (q.method === "POST" && q.url === "/act") {
        const a = (await bodyOf(q)) as Action;
        await (a.test ? test : w).act(a);
        demo?.publish();
        return send(200, view());
      }
      return send(404, { error: "There is nothing here." });
    } catch (e) {
      if (e instanceof Refusal) return send(e.stale ? 409 : 422, { error: e.message });
      console.error(e);
      return send(500, { error: "The helper failed. Its window shows why." });
    }
  });
  return server;
}

/** settings.json, with this computer's own changes from helper-data/settings.json. */
export function readSettings(root: string): Settings {
  const read = (p: string) => (existsSync(p) ? (JSON.parse(readFileSync(p, "utf8")) as Partial<Settings>) : {});
  const [base, own] = [read(join(root, "helper", "settings.json")) as Settings, read(join(root, "helper-data", "settings.json"))];
  return { ...base, ...own, ai: { ...base.ai, ...own.ai } };
}

/** Where the records are. The demo has a folder of its own, so it never opens the real records or approvals. */
export function placesOf(root: string, demo: boolean) {
  const data = demo ? join(root, "helper-data", "demo") : join(root, "helper-data");
  return { root, data, approved: demo ? join(data, "own-approvals.json") : join(root, "lib", "rule-watch", "approved-rules.json"), /** the list that the demo's pages read */ pages: join(data, "approved-rules.json"), fingerprints: join(root, "helper", "held-files.json") };
}

export async function main(root: string, demo = false) {
  const s = readSettings(root);
  const at = placesOf(root, demo);
  if (demo) setUpDemo(at, new Date());
  const w = new Watcher(s, at);
  await w.start();
  const pages = demo ? new DemoCalendar(at) : null;
  pages?.publish();
  const done = new DoneBook(join(at.data, "done.json"), () => new Map(w.known().duties.map((d) => [d.id, d.title])));
  await new Promise<void>((ready, fail) => serve(s, w, new Replay(s, at, w.known, undefined, pages), done, pages).once("error", fail).listen(s.port, "127.0.0.1", ready));
  console.log(`The helper is ready on 127.0.0.1:${s.port}.`);
  const every = s.checkEveryMinutes * 60_000;
  const round = () => {
    w.nextCheck = new Date(Date.now() + every).toISOString();
    w.work(true).catch((e) => console.error("The check failed:", e));
  };
  round();
  setInterval(round, every);
}
