import { useMemo, useState } from "react";
import { chaseList } from "../../../lib/core.js";
import { inr, fmtDate } from "../format";

// Who to chase today: one escalating draft per overdue client. Sending happens in the user's own mail app
// (mailto link), then "Mark sent" records it so the same client is not chased again within 7 days.
const LOG_KEY = "finops-chase-log-v1", SET_KEY = "finops-chase-settings-v1";
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked: still works for this visit */ } };
const UDYAM = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/i;

export default function ChaseList({ ds }) {
  const [log, setLog] = useState(() => read(LOG_KEY, []));
  const [settings, setSettings] = useState(() => read(SET_KEY, { udyam: "", pay: "" }));
  const [open, setOpen] = useState(null);
  const [copied, setCopied] = useState("");
  const udyamOk = !settings.udyam || UDYAM.test(settings.udyam.trim());
  const list = useMemo(() => chaseList(ds, { log, udyam: udyamOk ? settings.udyam.trim() : "", payDetails: settings.pay.trim() }), [ds, log, settings, udyamOk]);

  const save = (s) => { setSettings(s); write(SET_KEY, s); };
  const markSent = (r) => { const next = [...log, { date: ds.todayISO, client: r.client, stage: r.stage }]; setLog(next); write(LOG_KEY, next); setOpen(null); };
  const undo = (client) => { const i = log.map((l) => l.client).lastIndexOf(client); if (i < 0) return; const next = log.filter((_, j) => j !== i); setLog(next); write(LOG_KEY, next); };
  const copy = async (r) => { try { await navigator.clipboard.writeText(`Subject: ${r.subject}\n\n${r.body}`); setCopied(r.client); setTimeout(() => setCopied(""), 1500); } catch { setCopied(""); } };
  const mailto = (r) => `mailto:${encodeURIComponent(r.to)}?subject=${encodeURIComponent(r.subject)}&body=${encodeURIComponent(r.body)}`;

  if (!list.ready.length && !list.skipped.length) return null;
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Chase list <span className="muted">· {list.ready.length ? `${inr(list.totalToCollect)} to collect from ${list.ready.length} client${list.ready.length > 1 ? "s" : ""}` : "nobody to chase today"}</span></h2>
        <details className="chase-settings">
          <summary>Reminder settings</summary>
          <label className="field">Payment details (UPI / bank)<input value={settings.pay} placeholder="UPI: name@bank · A/c 1234, IFSC ABCD0123456" onChange={(e) => save({ ...settings, pay: e.target.value })} /></label>
          <label className="field">Your Udyam number (optional)<input value={settings.udyam} placeholder="UDYAM-MH-01-0001234" onChange={(e) => save({ ...settings, udyam: e.target.value })} /></label>
          {!udyamOk && <span className="drop-err">That does not look like a Udyam number (UDYAM-XX-00-0000000).</span>}
          <span className="sub">With a Udyam number, firm and final reminders mention your rights under the MSMED Act (45-day limit, interest on late payment).</span>
        </details>
      </div>
      <ul className="attention">
        {list.ready.map((r) => (
          <li key={r.client} className="chase-item">
            <div className="chase-row">
              <div><strong>{r.client}</strong> <span className={`pill stage${r.stage}`}>{r.tone}</span>
                <div className="sub">{r.invoices.length} invoice{r.invoices.length > 1 ? "s" : ""} · up to {r.maxDaysOverdue} days late{r.timesReminded ? ` · reminded ${r.timesReminded}×` : ""}{r.needsEmail ? " · no email in your data" : ""}</div>
              </div>
              <div className="att-right"><strong>{inr(r.totalOverdue)}</strong>
                <div className="chase-actions">
                  <button className="link" onClick={() => setOpen(open === r.client ? null : r.client)}>{open === r.client ? "Hide" : "Preview"}</button>
                  <a className="link" href={mailto(r)} onClick={() => setOpen(r.client)}>Open in email</a>
                  <button className="link" onClick={() => copy(r)}>{copied === r.client ? "Copied" : "Copy"}</button>
                  <button className="link" onClick={() => markSent(r)}>Mark sent</button>
                </div>
              </div>
            </div>
            {open === r.client && <pre className="chase-preview">{`To: ${r.to || "(add the client's email)"}\nSubject: ${r.subject}\n\n${r.body}`}</pre>}
          </li>
        ))}
        {list.skipped.map((s) => (
          <li key={s.client} className="chase-skipped">
            <div><strong>{s.client}</strong><div className="sub">{s.nextOn ? `Reminded ${s.lastSent === ds.todayISO ? "today" : fmtDate(s.lastSent)} · next reminder from ${fmtDate(s.nextOn)}` : s.reason}</div></div>
            <div className="att-right"><span>{inr(s.totalOverdue)}</span>{s.lastSent && <button className="link" onClick={() => undo(s.client)}>Undo mark sent</button>}</div>
          </li>
        ))}
      </ul>
      <p className="fine">Drafts only. Check that recent payments are in your data before sending. Reminders marked as sent are remembered in this browser, and each client is chased at most once every 7 days.</p>
    </section>
  );
}
