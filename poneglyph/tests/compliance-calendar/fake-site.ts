/* For the helper's tests: a small SEBI site and an AI that says what we tell it. */
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Fingerprint, Settings } from "@/helper/types";

/** A PDF with plain text. A page without lines is what a scan looks like to a computer. */
export function makePdf(pages: readonly (readonly string[])[]): Buffer {
  const objects: string[] = ["<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  pages.forEach((lines, i) => {
    const text = `BT /F1 9 Tf 12 TL 40 800 Td ${lines.map((l) => `(${l.replace(/[\\()]/g, "\\$&")}) Tj T*`).join(" ")} ET`;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 900 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`, `<< /Length ${text.length} >>\nstream\n${text}\nendstream`);
  });
  let out = "%PDF-1.4\n";
  const at = objects.map((o, i) => { const here = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return here; });
  const table = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

/** `listDate: ""` leaves the date out of the lists, as SEBI does for regulations */
export interface FakeDoc { n: number; title: string; path?: string; date?: string; listDate?: string; feed?: false; number?: string | null; pages: readonly (readonly string[])[]; modified?: string; pdf?: Buffer }

export class Site {
  docs: FakeDoc[] = [];
  /** answers every request with this status */
  down: number | null = null;
  gone = new Set<number>();
  opened: string[] = [];
  /** what /files shows */
  files = "";
  private server!: Server;
  base = "";

  async start(): Promise<this> {
    this.server = createServer((q, r) => {
      const url = q.url ?? "";
      this.opened.push(`${q.method} ${url}`);
      const send = (status: number, body: string | Buffer, more: Record<string, string> = {}) => { r.writeHead(status, { "content-length": String(Buffer.byteLength(body)), ...more }); r.end(q.method === "HEAD" ? undefined : body); };
      if (this.down) return send(this.down, "no");
      const row = (d: FakeDoc) => `<tr role='row'> <td>${d.listDate ?? d.date ?? "Dec 23, 2026"}</td> <td><a href="${this.link(d)}" class="points"> ${d.title}</a> </tr>`;
      if (url === "/rss") return send(200, `<rss><channel>${this.docs.filter((d) => d.feed !== false).map((d) => `<item><title>${d.title}</title><link>${this.link(d)}</link><pubDate>${d.date ?? "23 Dec, 2026"} +0530</pubDate></item>`).join("")}</channel></rss>`);
      if (url === "/list") return send(200, `<table><tr><th>Date</th><th>Title</th></tr>${this.docs.filter((d) => (d.path ?? "").startsWith("/legal") || !d.path).map(row).join("")}</table>`);
      if (url === "/files") return send(200, this.files);
      const doc = this.docs.find((d) => url.includes(`_${d.n}.`));
      if (!doc || this.gone.has(doc.n)) return send(404, "Page does not exist !!!");
      if (url.endsWith(".pdf")) return send(200, doc.pdf ?? makePdf(doc.pages), { "last-modified": doc.modified ?? "Wed, 23 Dec 2026 10:00:00 GMT" });
      return send(200, `<h1>${doc.title}</h1><div class='date_value'><h5>${doc.date ?? "Dec 23, 2026"}</h5></div><div class='id_area'><span>Circular No.: </span> <span>${doc.number ?? `HO/99/${doc.n}/2026-TEST`}</span></div><iframe src='../web/?file=${this.base}/attachdocs/f_${doc.n}.pdf'></iframe>`);
    });
    await new Promise<void>((done) => this.server.listen(0, "127.0.0.1", done));
    this.base = `http://127.0.0.1:${(this.server.address() as { port: number }).port}`;
    return this;
  }
  link = (d: FakeDoc) => `${this.base}${d.path ?? "/legal/circulars/dec-2026/"}doc_${d.n}.html`;
  stop() { this.server.closeAllConnections(); this.server.close(); }
}

export const ROOT = process.env.CALENDAR_ROOT!;

/** An empty place for one test's records. The project's own files are never touched. */
export function makePlaces(prints: readonly Fingerprint[] = []) {
  const data = mkdtempSync(join(tmpdir(), "rule-watch-test-"));
  mkdirSync(join(data, "run"));
  writeFileSync(join(data, "approved.json"), "[]\n");
  writeFileSync(join(data, "prints.json"), JSON.stringify(prints));
  return { root: ROOT, data, approved: join(data, "approved.json"), fingerprints: join(data, "prints.json") };
}

/** The AI gives the text in answer.txt. "!" at the start makes it fail with that text. */
export function makeSettings(site: Site, data: string, real: Settings): Settings {
  const script = join(data, "ai.mjs");
  writeFileSync(script, `import { appendFileSync, readFileSync } from "node:fs";
let q = ""; for await (const d of process.stdin) q += d;
appendFileSync(${JSON.stringify(join(data, "asked.txt"))}, q + "\\n=====\\n");
const a = readFileSync(${JSON.stringify(join(data, "answer.txt"))}, "utf8");
if (a.startsWith("!")) { console.log(JSON.stringify({ is_error: true, result: a.slice(1) })); process.exit(1); }
console.log(JSON.stringify({ is_error: false, result: a }));`);
  return {
    ...real, officialHosts: ["127.0.0.1"], timeoutSeconds: 5, retryPausesMs: [10],
    feed: { name: "Feed", url: `${site.base}/rss` }, lists: [{ name: "Circulars", url: `${site.base}/list` }],
    ai: { ...real.ai, name: "Test AI", command: process.execPath, args: [script], timeoutMinutes: 1 },
  };
}
export const answer = (data: string, text: string | object) => writeFileSync(join(data, "answer.txt"), typeof text === "string" ? text : JSON.stringify(text));
