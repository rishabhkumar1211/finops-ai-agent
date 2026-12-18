import { inr, fmtDate } from "../format";

const FILTERS = [["", "All"], ["overdue", "Overdue"], ["pending", "Pending"], ["paid", "Paid"]];

export default function InvoiceTable({ invoices, status, setStatus, query, setQuery, loading, onAsk }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Invoices</h2>
        <div className="toolbar">
          <div className="seg" role="tablist" aria-label="Filter by status">
            {FILTERS.map(([v, l]) => (
              <button key={v} className={status === v ? "on" : ""} onClick={() => setStatus(v)}>{l}</button>
            ))}
          </div>
          <input className="search" placeholder="Search client or invoice" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Invoice</th><th>Client</th><th className="num">Amount (incl. GST)</th><th>Due</th><th>Status</th><th></th></tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan="6" className="muted pad">Loading…</td></tr>}
            {!loading && invoices.length === 0 && <tr><td colSpan="6" className="muted pad">No invoices match.</td></tr>}
            {invoices.map((i) => (
              <tr key={i.id}>
                <td><strong>{i.id}</strong><div className="sub">{i.description}</div></td>
                <td>{i.client}</td>
                <td className="num">{inr(i.total)}<div className="sub">GST {i.gstRate}%</div></td>
                <td>{fmtDate(i.dueDate)}{i.daysOverdue > 0 && <div className="sub late">{i.daysOverdue} days late</div>}</td>
                <td><span className={`pill ${i.status}`}>{i.status}</span></td>
                <td className="actions">
                  {i.status !== "paid" && (
                    <button className="link" onClick={() => onAsk(`Draft a payment reminder for ${i.id}`)}>Draft reminder</button>
                  )}
                  <button className="link" onClick={() => onAsk(`Tell me about client ${i.client}: payment behaviour and risk`)}>Client risk</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
