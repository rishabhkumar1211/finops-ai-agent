import { providerName, missingKeyMessage } from "../lib/agent.js";

export default function handler(_req, res) {
  res.status(200).json({ ai: { provider: providerName(), ready: !missingKeyMessage() } });
}
