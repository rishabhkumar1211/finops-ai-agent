import { shortInr } from "../format";

export default function Kpis({ kpis, hasBills }) {
  const items = [
    { label: "Outstanding", value: shortInr(kpis.outstanding), hint: `${kpis.openCount} open invoices` },
    { label: "Overdue", value: shortInr(kpis.overdue), hint: `${kpis.overdueCount} invoices past due`, tone: "danger" },
    { label: "Collected this month", value: shortInr(kpis.collectedThisMonth), hint: "Payments received", tone: "good" },
    { label: "GST payable (this month)", value: shortInr(kpis.gstPayable), hint: hasBills ? "Output GST minus input credit" : "Output GST (no vendor bills uploaded)" },
  ];
  return (
    <section className="kpis" aria-label="Key figures">
      {items.map((k) => (
        <div key={k.label} className={`kpi ${k.tone || ""}`}>
          <span className="kpi-label">{k.label}</span>
          <strong className="kpi-value">{k.value}</strong>
          <span className="kpi-hint">{k.hint}</span>
        </div>
      ))}
    </section>
  );
}
