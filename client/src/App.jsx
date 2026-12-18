import { useState, useRef, useEffect } from "react";

const SUGGESTIONS = [
  "Which invoices are overdue and what is the total?",
  "Calculate GST on 48,000 at 12%",
  "When is GSTR-3B due in January 2027?",
];

export default function App() {
  const [messages, setMessages] = useState([]); // {role, content, trace?}
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const endRef = useRef(null);

  useEffect(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), [messages, loading]);

  async function send(text) {
    const content = text.trim();
    if (!content || loading) return;
    const next = [...messages, { role: "user", content }];
    setMessages(next);
    setInput("");
    setLoading(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.map(({ role, content }) => ({ role, content })) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      setMessages([...next, { role: "assistant", content: data.reply, trace: data.trace }]);
    } catch (e) {
      setMessages([...next, { role: "assistant", content: `Error: ${e.message}` }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app">
      <header>
        <h1>FinOps AI Agent</h1>
        <p>Claude + tool calling + MCP server over invoice and compliance data</p>
      </header>

      <main>
        {messages.length === 0 && (
          <div className="suggestions">
            {SUGGESTIONS.map((s) => (
              <button key={s} onClick={() => send(s)}>{s}</button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            <div className="bubble">{m.content}</div>
            {m.trace?.length > 0 && (
              <details className="trace">
                <summary>{m.trace.length} tool call(s)</summary>
                {m.trace.map((t, j) => (
                  <pre key={j}>{t.tool}({JSON.stringify(t.input)}){"\n"}{t.output}</pre>
                ))}
              </details>
            )}
          </div>
        ))}
        {loading && <div className="msg assistant"><div className="bubble">Thinking…</div></div>}
        <div ref={endRef} />
      </main>

      <div className="composer">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send(input)}
          placeholder="Ask about invoices, GST or filing deadlines…"
        />
        <button onClick={() => send(input)} disabled={loading}>Send</button>
      </div>
    </div>
  );
}
