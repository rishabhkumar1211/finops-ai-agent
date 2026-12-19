import { useEffect, useRef, useState } from "react";

const SUGGESTIONS = [
  "What should I chase first this week?",
  "Show my receivables aging and the biggest risk",
  "What is my GST payable this month?",
  "Which filings are due soon?",
  "Calculate GST on ₹48,000 at 12% (inclusive)",
];

function Rich({ text }) {
  return text.split("\n").map((line, i) => (
    <p key={i}>{line.split(/(\*\*[^*]+\*\*)/g).map((part, j) => part.startsWith("**") ? <strong key={j}>{part.slice(2, -2)}</strong> : part)}</p>
  ));
}

export default function Chat({ ai, data, pending, clearPending }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const endRef = useRef(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [messages, loading]);

  async function send(text) {
    const content = text.trim();
    if (!content || loading) return;
    const next = [...messages, { role: "user", content }];
    setMessages(next); setInput(""); setLoading(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.map(({ role, content }) => ({ role, content })), data: { invoices: data.invoices, bills: data.bills, company: data.company || "" } }),
      });
      const reply = await res.json().catch(() => ({ error: `Server error (${res.status})` }));
      if (!res.ok) throw new Error(reply.error || "Request failed");
      setMessages([...next, { role: "assistant", content: reply.reply || "(no answer)", trace: reply.trace }]);
    } catch (e) {
      setMessages([...next, { role: "assistant", content: e.message, error: true }]);
    } finally { setLoading(false); }
  }

  useEffect(() => { if (pending) { send(pending); clearPending(); } /* eslint-disable-next-line */ }, [pending]);

  return (
    <aside className="chat" aria-label="AI assistant">
      <div className="chat-head">
        <div><h2>AI assistant</h2><span className="sub">Answers from your uploaded data via MCP tools. Drafts only, never sends.</span></div>
        <span className={`status ${ai?.ready ? "ok" : "off"}`}>{ai?.ready ? "Online" : "Not configured"}</span>
      </div>
      <div className="chat-body">
        {messages.length === 0 && (
          <div className="chips">
            <p className="sub">Try asking:</p>
            {SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role} ${m.error ? "error" : ""}`}>
            <div className="bubble"><Rich text={m.content} /></div>
            {m.role === "assistant" && !m.error && (
              <div className="msg-tools">
                <button className="link" onClick={() => navigator.clipboard?.writeText(m.content)}>Copy</button>
                {m.trace?.length > 0 && (
                  <details><summary>{m.trace.length} tool call{m.trace.length > 1 ? "s" : ""}</summary>
                    {m.trace.map((t, j) => <pre key={j}>{t.tool}({JSON.stringify(t.input)})</pre>)}
                  </details>
                )}
              </div>
            )}
          </div>
        ))}
        {loading && <div className="msg assistant"><div className="bubble typing"><span /><span /><span /></div></div>}
        <div ref={endRef} />
      </div>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about invoices, GST or deadlines…" aria-label="Message" />
        <button type="submit" disabled={loading || !input.trim()}>Send</button>
      </form>
    </aside>
  );
}
