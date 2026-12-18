import { runAgent, missingKeyMessage } from "../lib/agent.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const messages = req.body?.messages;
  if (!Array.isArray(messages) || !messages.length) return res.status(400).json({ error: "messages[] required" });
  const problem = missingKeyMessage();
  if (problem) return res.status(503).json({ error: problem });
  try {
    const trimmed = messages.slice(-12).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content).slice(0, 4000) }));
    res.status(200).json(await runAgent(trimmed));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message || "Agent failed" });
  }
}
