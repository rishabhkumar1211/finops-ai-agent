import { runAgent, missingKeyMessage } from "../lib/agent.js";
import { sanitizeBase } from "../lib/sanitize.js";
import { buildDataset } from "../lib/core.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const { messages, data } = req.body || {};
  if (!Array.isArray(messages) || !messages.length) return res.status(400).json({ error: "messages[] required" });
  if (!data) return res.status(400).json({ error: "No data loaded. Upload your invoices (or choose demo data) first." });
  const problem = missingKeyMessage();
  if (problem) return res.status(503).json({ error: problem });
  const { base, error } = sanitizeBase(data);
  if (error) return res.status(400).json({ error });
  try {
    const trimmed = messages.slice(-12).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content).slice(0, 4000) }));
    res.status(200).json(await runAgent(trimmed, buildDataset(base)));
  } catch (e) {
    console.error(e.message);
    res.status(500).json({ error: e.message || "Agent failed" });
  }
}
