"use client";

import { useState, type ReactNode } from "react";

/** A closed group with a heading and a count. */
export function Group({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <details open={open} onToggle={(e) => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open); }}>
      <summary className="row between" style={{ padding: "10px 2px", borderBottom: "1.5px solid var(--ink-10)" }}>
        <span style={{ fontWeight: 600, fontSize: 15 }}>{title} ({count})</span>
        <span className="small" aria-hidden style={{ textDecoration: "underline" }}>{open ? "Close" : "Open"}</span>
      </summary>
      {open ? <div className="stack" style={{ gap: 10, padding: "12px 0" }}>{children}</div> : null}
    </details>
  );
}
