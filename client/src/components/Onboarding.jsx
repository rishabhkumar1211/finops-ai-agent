import { useRef, useState } from "react";
import { importFile, downloadTemplate } from "../importFile";

function Drop({ label, hint, optional, result, busy, onFile, onClear }) {
  const ref = useRef(null);
  const [drag, setDrag] = useState(false);
  const ok = result && !result.fatal;
  return (
    <div className={`drop ${drag ? "drag" : ""} ${ok ? "done" : ""}`}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); e.dataTransfer.files[0] && onFile(e.dataTransfer.files[0]); }}>
      <input ref={ref} type="file" accept=".csv,.xlsx" hidden onChange={(e) => { e.target.files[0] && onFile(e.target.files[0]); e.target.value = ""; }} />
      <div className="drop-title">{label}{optional && <span className="opt"> optional</span>}</div>
      <div className="sub">{hint}</div>
      {busy && <div className="sub">Reading…</div>}
      {ok && <div className="drop-ok">✓ {result.records.length} rows ready{result.skipped.length ? `, ${result.skipped.length} skipped` : ""}</div>}
      {result?.fatal && <div className="drop-err">{result.fatal}</div>}
      <div className="drop-actions">
        <button type="button" className="btn" onClick={() => ref.current.click()}>{ok ? "Replace file" : "Choose CSV or Excel file"}</button>
        {ok && <button type="button" className="link" onClick={onClear}>Remove</button>}
      </div>
    </div>
  );
}

export default function Onboarding({ onReady, onDemo }) {
  const [inv, setInv] = useState(null);
  const [bills, setBills] = useState(null);
  const [busy, setBusy] = useState("");
  const [company, setCompany] = useState("");

  async function load(kind, file) {
    setBusy(kind);
    const r = await importFile(file, kind);
    (kind === "invoices" ? setInv : setBills)(r);
    setBusy("");
  }
  const canStart = inv && !inv.fatal;

  return (
    <div className="onboard">
      <div className="onboard-card">
        <h1>Bring your own invoices</h1>
        <p className="lead">Upload an export from Tally, Zoho Books, Vyapar, Busy or Excel. You get a live receivables dashboard and an AI assistant that answers questions about <em>your</em> numbers.</p>

        <div className="drops">
          <Drop label="Sales invoices" hint="Needs: customer, invoice date, and amount or total. GST rate, due date, paid date or balance make it more accurate." busy={busy === "invoices"} result={inv} onFile={(f) => load("invoices", f)} onClear={() => setInv(null)} />
          <Drop label="Vendor bills" optional hint="Used for input tax credit in your GST position. Skip it if you only want receivables." busy={busy === "bills"} result={bills} onFile={(f) => load("bills", f)} onClear={() => setBills(null)} />
        </div>

        {inv && !inv.fatal && (inv.warnings.length > 0 || inv.skipped.length > 0) && (
          <div className="report">
            <strong>Import notes</strong>
            <ul>{inv.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            {inv.skipped.length > 0 && (
              <details><summary>Skipped rows ({inv.skipped.length})</summary>
                <ul>{inv.skipped.slice(0, 15).map((s) => <li key={s.line}>Row {s.line}: {s.reason}</li>)}</ul>
                {inv.skipped.length > 15 && <p className="sub">…and {inv.skipped.length - 15} more.</p>}
              </details>
            )}
          </div>
        )}

        <label className="field">Your company name <span className="opt">optional, used in reminder emails</span>
          <input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Sharma Traders" />
        </label>

        <div className="cta">
          <button className="primary" disabled={!canStart} onClick={() => onReady({ invoices: inv.records, bills: bills && !bills.fatal ? bills.records : [], company: company.trim() })}>Open dashboard</button>
          <button className="btn" onClick={onDemo}>Try with demo data</button>
        </div>

        <div className="help">
          <div><strong>Not sure about the format?</strong> Download a template: <button className="link" onClick={() => downloadTemplate("invoices")}>invoices.csv</button> · <button className="link" onClick={() => downloadTemplate("bills")}>bills.csv</button>. Common column names from Tally, Zoho and Vyapar exports are recognised automatically.</div>
          <div className="privacy"><strong>Privacy:</strong> your file is read and analysed in your browser and is not saved on any server. When you ask the AI assistant a question, the relevant data is sent to the AI provider to produce that answer. Do not upload anything you are not comfortable sharing with an AI service.</div>
        </div>
      </div>
    </div>
  );
}
