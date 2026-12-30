import { DOCUMENTS } from "@/lib/compliance-calendar/documents";
import { formatDate } from "@/lib/compliance-calendar/engine";
import { EXCHANGE_DAYS, HOLIDAY_LISTS } from "@/lib/compliance-calendar/holidays";

/** Every holiday the tools use, with the notice it comes from. */
export function Holidays() {
  return (
    <details>
      <summary style={{ fontWeight: 600, fontSize: 14, padding: "6px 0" }}>The holiday list ({EXCHANGE_DAYS.holidays.length})</summary>
      <div className="stack" style={{ gap: 14, fontSize: 14, lineHeight: 1.6 }}>
        <p>Weekdays only. An exchange can still change its list, so check its site before a tight deadline.</p>
        {HOLIDAY_LISTS.map((l) => (
          <div key={l.year}>
            <h3 style={{ fontSize: 15 }}>{l.year}</h3>
            <p>
              Source:{" "}
              {l.docs.map((id, n) => {
                const d = DOCUMENTS.find((x) => x.id === id)!;
                return (
                  <span key={id}>
                    {n ? "; changed by " : ""}
                    <a href={d.link} target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>{d.title} (opens in a new tab)</a>
                    , {d.number}{d.date ? `, ${formatDate(d.date)}` : ""}
                  </span>
                );
              })}
            </p>
            <ul style={{ paddingLeft: 20 }}>{l.days.map((d) => <li key={d.date}>{formatDate(d.date)}: {d.name}</li>)}</ul>
          </div>
        ))}
      </div>
    </details>
  );
}
