import { useEffect, useMemo, useState } from "react";
import Kpis from "./components/Kpis";
import InvoiceTable from "./components/InvoiceTable";
import { Aging, Deadlines, TopOverdue } from "./components/Insights";
import Chat from "./components/Chat";
import ChaseList from "./components/ChaseList";
import Onboarding from "./components/Onboarding";
import { buildDataset, dashboard, demoBase, sortInvoices } from "../../lib/core.js";

const KEY = "finops-data-v1";
const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } };

export default function App() {
  const [data, setData] = useState(load); // { invoices, bills, company, demo? }
  const [ai, setAi] = useState(null);
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState("");

  useEffect(() => { fetch("/api/health").then((r) => r.json()).then((d) => setAi(d.ai)).catch(() => setAi({ ready: false })); }, []);
  useEffect(() => { try { data ? sessionStorage.setItem(KEY, JSON.stringify(data)) : sessionStorage.removeItem(KEY); } catch { /* storage full or blocked */ } }, [data]);

  const ds = useMemo(() => (data ? buildDataset(data) : null), [data]);
  const dash = useMemo(() => (ds ? dashboard(ds) : null), [ds]);
  const rows = useMemo(() => {
    if (!ds) return [];
    const q = query.trim().toLowerCase();
    return sortInvoices(ds.invoices.filter((i) => (!status || i.status === status) && (!q || `${i.id} ${i.client} ${i.description}`.toLowerCase().includes(q))));
  }, [ds, status, query]);

  if (!ds) return <Onboarding onReady={(d) => setData(d)} onDemo={() => setData({ ...demoBase(), demo: true })} />;

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="logo" aria-hidden="true">F</span>
          <div><strong>FinOps Desk</strong><span className="sub">{data.company || (data.demo ? "Demo company" : "Your data")}</span></div>
        </div>
        <div className="topbar-right">
          <span className={`data-tag ${data.demo ? "demo" : "live"}`}>{data.demo ? "Demo data" : `${ds.invoices.length} invoices${ds.bills.length ? ` · ${ds.bills.length} bills` : ""} · as of ${ds.todayISO}`}</span>
          <button className="btn" onClick={() => { setData(null); setStatus(""); setQuery(""); }}>{data.demo ? "Use my data" : "Replace data"}</button>
        </div>
      </header>

      <main className="layout">
        <div className="main-col">
          {data.demo && <div className="banner">You are looking at generated demo data. Click <strong>Use my data</strong> to upload your own invoices.</div>}
          <Kpis kpis={dash.kpis} hasBills={ds.bills.length > 0} />
          <InvoiceTable invoices={rows} status={status} setStatus={setStatus} query={query} setQuery={setQuery} onAsk={setPending} />
          <div className="grid2">
            <Aging aging={dash.aging} />
            <Deadlines deadlines={dash.deadlines} />
          </div>
          <ChaseList ds={ds} />
          <TopOverdue rows={dash.topOverdue} onAsk={setPending} />
        </div>
        <Chat ai={ai} data={data} pending={pending} clearPending={() => setPending("")} />
      </main>
    </div>
  );
}
