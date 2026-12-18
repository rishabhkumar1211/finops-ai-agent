import { useEffect, useState } from "react";
import Kpis from "./components/Kpis";
import InvoiceTable from "./components/InvoiceTable";
import { Aging, Deadlines, TopOverdue } from "./components/Insights";
import Chat from "./components/Chat";

export default function App() {
  const [summary, setSummary] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");

  useEffect(() => {
    fetch("/api/summary").then((r) => r.json()).then(setSummary).catch(() => setError("Could not load dashboard data."));
  }, []);

  useEffect(() => {
    const p = new URLSearchParams();
    if (status) p.set("status", status);
    if (query) p.set("q", query);
    setLoading(true);
    const t = setTimeout(() => {
      fetch(`/api/invoices?${p}`).then((r) => r.json()).then((d) => setInvoices(d.invoices)).catch(() => setError("Could not load invoices.")).finally(() => setLoading(false));
    }, query ? 250 : 0);
    return () => clearTimeout(t);
  }, [status, query]);

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="logo" aria-hidden="true">F</span>
          <div><strong>FinOps Desk</strong><span className="sub">{summary?.company?.name ?? "Loading…"}</span></div>
        </div>
        <span className="demo-tag">Demo data · refreshes daily</span>
      </header>

      <main className="layout">
        <div className="main-col">
          {error && <div className="alert">{error}</div>}
          {summary && <Kpis kpis={summary.kpis} />}
          <InvoiceTable invoices={invoices} status={status} setStatus={setStatus} query={query} setQuery={setQuery} loading={loading} onAsk={setPending} />
          {summary && (
            <div className="grid2">
              <Aging aging={summary.aging} />
              <Deadlines deadlines={summary.deadlines} />
            </div>
          )}
          {summary && <TopOverdue rows={summary.topOverdue} onAsk={setPending} />}
        </div>
        <Chat ai={summary?.ai} pending={pending} clearPending={() => setPending("")} />
      </main>
    </div>
  );
}
