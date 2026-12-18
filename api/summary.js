import { dashboard } from "../lib/analytics.js";
import { company } from "../lib/data.js";
import { providerName, missingKeyMessage } from "../lib/agent.js";

export default function handler(_req, res) {
  res.status(200).json({ company, ...dashboard(), ai: { provider: providerName(), ready: !missingKeyMessage() } });
}
