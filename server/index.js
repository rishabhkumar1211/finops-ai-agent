import "dotenv/config";
import express from "express";
import cors from "cors";
import { runAgent, missingKeyMessage } from "./agent.js";

const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.post("/api/chat", async (req, res) => {
  const { messages } = req.body || {};
  if (!Array.isArray(messages) || messages.length === 0) return res.status(400).json({ error: "messages[] required" });
  const keyProblem = missingKeyMessage();
  if (keyProblem) return res.status(500).json({ error: keyProblem });
  try {
    res.json(await runAgent(messages));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`API on http://localhost:${port}`));
