/* The official sites: opening an address and reading SEBI's lists and pages.
   Only the hosts in settings.json are ever opened. A refusal is reported, and
   never worked around. */
import { createHash } from "node:crypto";
import type { ISODate } from "@/lib/compliance-calendar/types";
import { datesIn } from "@/lib/rule-watch/text";
import type { Settings } from "./types";

type Web = Pick<Settings, "officialHosts" | "timeoutSeconds" | "largestFileMB" | "userAgent" | "retryPausesMs">;

/** "gone": the site says that the page does not exist any more. "dropped": there
    was no answer at all, so it is worth another try. */
export class WebProblem extends Error {
  readonly gone: boolean;
  readonly dropped: boolean;
  constructor(message: string, kind: "gone" | "dropped" | null = null) { super(message); this.gone = kind === "gone"; this.dropped = kind === "dropped"; }
}

/** codes that do not mean a lost connection, such as a bad certificate */
const FINAL = /CERT|SIGNATURE|TLS|SSL/;
const NO_INTERNET = new Set(["ENOTFOUND", "EAI_AGAIN", "ENETUNREACH", "ENETDOWN"]);
const MB = 1024 * 1024;

function problemOf(e: unknown, host: string): WebProblem {
  if (e instanceof WebProblem) return e;
  const err = e as { name?: string; cause?: { code?: string } };
  const code = err.cause?.code ?? "";
  if (err.name === "TimeoutError") return new WebProblem(`${host} did not answer in time.`, "dropped");
  if (NO_INTERNET.has(code)) return new WebProblem(`${host} was not found. Check the internet connection.`, "dropped");
  return new WebProblem(`${host} could not be reached${code ? ` (${code})` : ""}.`, FINAL.test(code) ? null : "dropped");
}

export interface Answer { url: string; bytes: Buffer; modified: string | null; length: number }

const isLocal = (u: URL) => u.hostname === "127.0.0.1";

/** Opens an address. A dropped connection is tried again. A refusal is not. */
export async function open(url: string, web: Web, method: "GET" | "HEAD" = "GET"): Promise<Answer> {
  for (const pause of web.retryPausesMs) {
    try { return await openOnce(url, web, method); } catch (e) {
      if (!(e instanceof WebProblem) || !e.dropped) throw e;
      await new Promise((done) => setTimeout(done, pause));
    }
  }
  return openOnce(url, web, method);
}

async function openOnce(url: string, web: Web, method: "GET" | "HEAD"): Promise<Answer> {
  let at = new URL(url);
  try {
    for (let hops = 0; hops < 4; hops++) {
      if (!web.officialHosts.includes(at.hostname) || (at.protocol !== "https:" && !isLocal(at))) throw new WebProblem(`${at.hostname} is not on the list of official sites.`);
      const r = await fetch(at, { method, redirect: "manual", headers: { "user-agent": web.userAgent }, signal: AbortSignal.timeout(web.timeoutSeconds * 1000) });
      const next = r.headers.get("location");
      if (r.status >= 300 && r.status < 400 && next) { at = new URL(next, at); continue; }
      if (r.status === 404 || r.status === 410) throw new WebProblem(`The page does not exist any more (${r.status}).`, "gone");
      if (!r.ok) throw new WebProblem(`${at.hostname} refused or failed (${r.status}).`);
      const parts: Uint8Array[] = [];
      let size = 0;
      if (r.body && method === "GET") {
        for await (const part of r.body as unknown as AsyncIterable<Uint8Array>) {
          size += part.length;
          if (size > web.largestFileMB * MB) throw new WebProblem(`The file is larger than ${web.largestFileMB} MB.`);
          parts.push(part);
        }
      }
      return { url: at.href, bytes: Buffer.concat(parts), modified: r.headers.get("last-modified"), length: Number(r.headers.get("content-length") ?? size) };
    }
    throw new WebProblem(`${at.hostname} sent us round in circles.`);
  } catch (e) {
    throw problemOf(e, at.hostname);
  }
}

/* ── reading what came back ──────────────────────────────────────────── */

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", ndash: "–", mdash: "—" };
const plain = (html: string): string =>
  html
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) => (dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : (ENTITIES[name] ?? all)))
    .replace(/\s+/g, " ")
    .trim();
const firstDate = (s: string): ISODate | null => [...datesIn(s)][0] ?? null;

export interface Listed { id: string; title: string; url: string; date: ISODate | null }

/** SEBI's own number for a document is at the end of its address. */
export const idOf = (url: string): string | null => {
  const n = url.match(/_(\d+)\.html$/)?.[1];
  return n ? `sebi-${n}` : null;
};

function listed(url: string, title: string, date: string): Listed[] {
  const id = idOf(url.trim());
  return id && plain(title) ? [{ id, title: plain(title), url: url.trim(), date: firstDate(plain(date)) }] : [];
}

export const readFeed = (xml: string): Listed[] =>
  [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, item]) => {
    const get = (tag: string) => item.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))?.[1] ?? "";
    return listed(plain(get("link")), get("title"), get("pubDate"));
  });

export const readList = (html: string): Listed[] =>
  [...html.matchAll(/<tr[^>]*>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>\s*<a[^>]*?href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/g)].flatMap(([, date, url, title]) => listed(url, title, date));

/** A list that links to files, not to pages: a title, a date, and the file. The central
    KYC registry writes blocks, and SEBI writes its questions and answers as a table. */
export const readFiles = (html: string, base: string): Listed[] => [
  ...[...html.matchAll(/<p(?:\s[^>]*)?>((?:(?!<p[\s>])[\s\S])*?)<\/p>\s*<h5[^>]*>([\s\S]*?)<\/h5>(?:(?!<p[\s>])[\s\S])*?href=["']([^"']+\.pdf)["']/gi)].map(([, title, date, href]) => ({ title, date, href })),
  ...[...html.matchAll(/<tr[^>]*>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>(?:(?!<\/td>)[\s\S])*?href=["']([^"']+\.pdf)["'][^>]*>([\s\S]*?)<\/a>/gi)].map(([, date, href, title]) => ({ title, date, href })),
].map(({ title, date, href }) => {
  const url = new URL(href, base).href;
  return { id: `file-${createHash("sha256").update(url).digest("hex").slice(0, 10)}`, title: plain(title), url, date: firstDate(plain(date)) };
});

export interface DocumentPage { file: string | null; number: string | null; date: ISODate | null; title: string | null }

/** The page of one document: the file it shows, its number and its date. */
export function readPage(html: string, url: string): DocumentPage {
  const file = html.match(/<iframe[^>]*?src=["'][^"']*?file=([^"'&]+)/i)?.[1] ?? html.match(/href=["']([^"']*\/attachdocs\/[^"']+\.pdf)["']/i)?.[1];
  const area = html.match(/class=['"]id_area['"][^>]*>([\s\S]*?)<\/div>/)?.[1] ?? "";
  const [name, number] = [...area.matchAll(/<span[^>]*>([\s\S]*?)<\/span>/g)].map((m) => plain(m[1]));
  return {
    file: file ? new URL(decodeURIComponent(file), url).href : null,
    number: /No\b/i.test(name ?? "") && number ? number : null,
    date: firstDate(plain(html.match(/class=['"]date_value['"][^>]*>([\s\S]*?)<\/h5>/)?.[1] ?? "")),
    title: plain(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "") || null,
  };
}

/** The same regulations, whatever the date of the last change. */
export const sameRules = (title: string): string =>
  title.toLowerCase().replace(/securities and exchange board of india/g, "sebi").replace(/\[[^\]]*\]?/g, " ").replace(/\((?:with effect|last amended)[^)]*\)?/g, " ").replace(/last amended.*$/, " ").replace(/[^a-z0-9]+/g, " ").trim();
