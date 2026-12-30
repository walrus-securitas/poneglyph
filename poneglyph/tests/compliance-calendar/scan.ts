/* Finds typed-in dates, periods, limits and item names. Used by one-source.test.ts. */

const MONTH = "January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec";
const WORD = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|twenty[- ]one|thirty|thirty[- ]six|forty[- ]five|sixty|ninety";

const PATTERNS: readonly [string, RegExp][] = [
  ["a date", new RegExp(`\\b20\\d\\d-\\d\\d-\\d\\d\\b|\\b\\d{1,2}(?:st|nd|rd|th)? (?:${MONTH})\\b|\\b(?:${MONTH}) \\d{1,2}\\b(?!\\d)|\\bFY ?20\\d\\d`)],
  ["a day of the month", /\bby the \d{1,2}(?:st|nd|rd|th)\b/i],
  ["a period", new RegExp(`\\b(?:\\d[\\d,]*|${WORD})[- ](?:calendar |working |business )?(?:day|week|month|hour|year)s?\\b`, "i")],
  ["a money limit", /(?:Rs|INR|₹)\.? ?\d|\b[\d,]+ ?(?:crore|lakh)|\b(?:one|two|three|five|ten|fifty) (?:crore|lakh)/i],
  ["a percentage", /\b\d[\d.]* ?(?:%(?!\s*\d)|per ?cent)/i],
];

/** What is typed into this text that should come from the data. */
export function typedIn(text: string): string[] {
  return PATTERNS.flatMap(([what, re]) => {
    const m = text.match(re);
    return m ? [`${what}: "${m[0]}"`] : [];
  });
}

const withoutComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " ")).replace(/(^|\s)\/\/.*$/gm, "$1");

/** The only numbers the engine needs: how clocks, calendars and Indian money
    work. Any other number in engine code fails the test. */
const CALENDAR_MATHS = [
  /\.slice\([\d, -]+\)/g, /\.padStart\(\d, "0"\)/g, /"[^"]*"/g, /\\d\{\d\}/g, "([01]\\d|2[0-3]):[0-5]\\d",
  "DAY_MS = 86_400_000", "WORKING_DAYS_IN_MONTH = 20", "330 * 60_000", "CRORE = 10_000_000", "LAKH = 100_000",
  "weekday !== 6", "+ 12) % 12", "% 3 ===", "% 100", ") / 100", "-7 * timing.amount", "n > 10 && n < 14 ? 0 : n % 10",
];

/** Numbers in an engine file that are not calendar maths, with line numbers. */
export function otherNumbers(code: string): string[] {
  return withoutComments(code).split("\n").flatMap((line, n) => {
    const rest = CALENDAR_MATHS.reduce<string>((s, x) => s.replaceAll(x, ""), line);
    return (rest.match(/(?<![\w.$])\d[\d_]*(?!\w)/g) ?? []).filter((x) => Number(x.replaceAll("_", "")) > 1).map((x) => `line ${n + 1}: the number ${x}`);
  });
}

/** Problems in a page or engine file, with line numbers. */
export function scanCode(code: string, ids: readonly string[]): string[] {
  const out: string[] = [];
  withoutComments(code).split("\n").forEach((line, n) => {
    const add = (what: string) => out.push(`line ${n + 1}: ${what}`);
    typedIn(line).forEach(add);
    for (const m of line.matchAll(/\b(?:amount|day|month|days|months|weeks|hours|percent|rupees|workingDays)\s*(?::\s*number\s*)?[:=]\s*(\d+)/g)) add(`a number for a rule: "${m[0]}"`);
    for (const m of line.matchAll(/\b(?:addCalendarDays|addWorkingDays|addMonths)\([^()]*(?:\([^()]*\))?[^()]*,\s*(-?\d[\d_]*)\s*[,)]/g)) {
      if (Math.abs(Number(m[1])) > 1) add(`a number of days or months: "${m[0]}"`);
    }
    for (const m of line.matchAll(/["'`]([a-z0-9]+(?:-[a-z0-9]+)+)["'`]/g)) if (ids.includes(m[1])) add(`one item's or question's name: "${m[1]}"`);
  });
  return out;
}
