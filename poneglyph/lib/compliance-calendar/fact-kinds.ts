/* Compliance Calendar: shorthand for the facts files. */
import type { FactValue, ISODate, SourceRef, Unit } from "./types";

export const date = (d: ISODate): FactValue => ({ kind: "date", date: d });
export const lasts = (amount: number, unit: Unit | "days" | "years"): FactValue => ({ kind: "period", amount, unit });
export const crore = (n: number): FactValue => ({ kind: "money", rupees: n * 10_000_000 });
export const rupees = (n: number): FactValue => ({ kind: "money", rupees: n });
export const lakh = (n: number): FactValue => ({ kind: "money", rupees: n * 100_000 });
export const percent = (n: number): FactValue => ({ kind: "percent", percent: n });
export const count = (n: number, of: string): FactValue => ({ kind: "count", count: n, of });
export const from = (doc: SourceRef["doc"], paragraph: string, quote: string, byEye?: true) => ({ doc, paragraph, quote, ...(byEye ? { byEye } : {}) });
