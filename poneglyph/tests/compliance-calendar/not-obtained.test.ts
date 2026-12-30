/* Documents we know of but could not get. They must show beside the read
   totals on Documents Covered and in the brief, each with its reason, and the
   numbers must be counted. The user named the seven on 24 December 2026. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Brief } from "@/app/compliance-brief/Brief";
import { DocumentsCovered } from "@/app/documents-covered/DocumentsCovered";
import { countNotObtained, DOCUMENTS, GAPS, NOT_CHECKED, NOT_OBTAINED } from "@/lib/compliance-calendar/documents";

const read = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/\s+/g, " ");
const covered = () => read(renderToStaticMarkup(createElement(DocumentsCovered)));
const brief = () => read(renderToStaticMarkup(createElement(Brief, { date: "2026-12-24" })));

test("one document is known but not obtained: the FATCA and CRS note", () => {
  assert.deepEqual(NOT_OBTAINED.map((n) => n.documents.length), [1]);
  assert.match(NOT_OBTAINED[0].title, /FATCA and CRS.*24 July 2026/);
  for (const n of NOT_OBTAINED) assert.ok(n.reason.trim(), n.title);
});

test("the counts are counted: fewer documents give lower numbers", () => {
  /* only the FATCA note is in the list, read in part from an unofficial copy */
  const order = { title: "An order", documents: ["one", "two"], reason: "Not found.", note: "" };
  assert.deepEqual(countNotObtained(), { all: 1, notInList: 0 });
  assert.deepEqual(countNotObtained([]), { all: 0, notInList: 0 });
  assert.deepEqual(countNotObtained([...NOT_OBTAINED, order]), { all: 3, notInList: 2 });
  for (const n of NOT_OBTAINED) if (n.inList) assert.ok(DOCUMENTS.some((d) => d.id === n.inList), n.inList);
});

test("Documents Covered shows them right after the read totals, each with its reason", () => {
  const page = covered();
  const at = page.indexOf("Known but not obtained (1)");
  assert.ok(at > page.indexOf("read in part"), "after the read totals");
  assert.ok(at < page.indexOf("How far read") && at < page.indexOf("What is missing"), "before the rest");
  assert.doesNotMatch(page, /of them are not among/);
  for (const n of NOT_OBTAINED) assert.ok(page.includes(n.title) && page.includes(n.reason), n.title);
});

test("the brief shows them beside the documents read only in part, each with its reason", () => {
  const page = brief();
  assert.ok(page.includes("Known but not obtained (1):"));
  assert.ok(page.indexOf("Known but not obtained") > page.indexOf("read only in part"));
  assert.ok(page.indexOf("Known but not obtained") < page.indexOf("Overdue unless done"));
  for (const n of NOT_OBTAINED) assert.ok(page.includes(n.title) && page.includes(n.reason), n.title);
});

test("both pages say that APMI's circulars page needs a login and was not checked", () => {
  assert.equal(NOT_CHECKED, "APMI's circulars page needs a login, so it was not checked.");
  for (const page of [covered(), brief()]) assert.equal(page.split(NOT_CHECKED).length, 2, "said once");
});

test("none of this is said a second time under 'What is missing'", () => {
  assert.doesNotMatch(GAPS.map((g) => g.about).join(" | "), /FATCA|Income-tax Rules|April 2024|APMI/);
});
