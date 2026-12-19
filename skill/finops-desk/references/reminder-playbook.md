# Payment reminder playbook

The script's `remind` command drafts an email. Choose the tone by how late the invoice is and the client's history (`client <name>`).

| Situation | Tone | Notes |
|---|---|---|
| Due in the next few days, or up to ~2 weeks late, good history | polite | Assume an oversight. Mention the invoice number, amount and due date. |
| 15-30 days late, or second reminder | polite, more direct | Ask for an expected payment date. |
| 30+ days late, or repeated delays | firm | Set a clear window (default: 5 working days) and mention credit terms. |
| 60+ days late | firm, then escalate | Suggest a call, and ask the user whether to involve a senior contact or review credit terms. Legal notices are for the user and their advisers to decide, not the agent. |

## Before the user sends

1. Confirm the invoice is really unpaid (recent payments may not be in the export yet).
2. Check the recipient address. If an email-verification tool is available, use it with the user's approval.
3. Add any context only the user knows (a dispute, a promised payment date).

## Never

- Threaten legal action or make claims about penalties or interest unless the user supplies the contract terms.
- Send the email. Show the draft and stop.
