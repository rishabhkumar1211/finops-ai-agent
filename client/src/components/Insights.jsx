import { inr, shortInr, fmtDate } from "../format";

export function Aging({ aging }) {
  const max = Math.max(...aging.map((a) => a.amount), 1);
  const tones = ["ok", "warn", "warn2", "bad"];
  return (
    <section className="panel">
      <div className="panel-head"><h2>Receivables aging</h2></div>
      <div className="bars">
        {aging.map((b, i) => (
          <div key={b.key} className="bar-row">
            <span className="bar-label">{b.label}</span>
            <div className="bar-track"><div className={`bar-fill ${tones[i]}`} style={{ width: `${Math.max((b.amount / max) * 100, b.amount ? 3 : 0)}%` }} /></div>
            <span className="bar-val">{shortInr(b.amount)}<small> · {b.count}</small></span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Deadlines({ deadlines }) {
  return (
    <section className="panel">
      <div className="panel-head"><h2>Upcoming compliance</h2></div>
      <ul className="deadlines">
        {deadlines.map((d) => (
          <li key={d.filing + d.dueDate}>
            <div><strong>{d.filing}</strong><div className="sub">{d.note}</div></div>
            <div className="due"><span>{fmtDate(d.dueDate)}</span><span className={`days ${d.daysLeft <= 3 ? "soon" : ""}`}>{d.daysLeft === 0 ? "Today" : `${d.daysLeft} days`}</span></div>
          </li>
        ))}
      </ul>
      <p className="fine">Indicative dates. Verify on the official portal.</p>
    </section>
  );
}

export function TopOverdue({ rows, onAsk }) {
  if (!rows.length) return null;
  return (
    <section className="panel">
      <div className="panel-head"><h2>Needs attention</h2></div>
      <ul className="attention">
        {rows.map((r) => (
          <li key={r.id}>
            <div><strong>{r.client}</strong><div className="sub">{r.id} · {r.daysOverdue} days overdue</div></div>
            <div className="att-right"><strong>{inr(r.outstanding)}</strong>
              <button className="link" onClick={() => onAsk(`Draft a ${r.daysOverdue > 30 ? "firm" : "polite"} payment reminder for ${r.id}`)}>Draft reminder</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
