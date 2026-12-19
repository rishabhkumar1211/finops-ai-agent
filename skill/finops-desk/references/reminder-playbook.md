# Payment reminder playbook

`chase` picks the tone for each client automatically. `remind` drafts one invoice and takes `--tone polite|firm`. Use `client <name>` for the history behind a decision.

## How `chase` escalates

| Stage | When | What the email does |
|---|---|---|
| Friendly | Up to 15 days late, first reminder | Assumes an oversight, lists the invoices and total, and says to ignore it if payment is on its way. |
| Firm | 16-45 days late, or a friendly reminder went unanswered | Asks for payment within 7 days or an expected payment date. |
| Final notice | More than 45 days late, or a firm reminder went unanswered | Asks for payment within 7 days and says further supplies may be put on hold and recovery pursued. |

A client stays at least 7 days between reminders (change it with `--cooldown`). Each reminder logged with `record-sent` moves the next one up a stage if the client still has not paid.

**MSME line.** If the user gives their Udyam number (`--udyam`), firm and final reminders add one factual sentence on the MSMED Act: payment within the agreed period, at most 45 days from acceptance, with interest at three times the RBI bank rate on delays. Add it only for a user who says they are registered as micro or small. See `ask "MSME late payment interest"` for the sources.

## Before anything is sent

1. Check that recent payments are in the export. A reminder to a client who has paid hurts the relationship more than it helps.
2. Check each recipient address. If an email-verification tool is available, use it with the user's approval.
3. Add any context only the user knows: a dispute, a promised payment date, a client who should be called instead of emailed.
4. Get the user's explicit approval of the exact list and drafts. Send through the user's own connected email tool, one email per client, then run `record-sent` for the clients actually emailed.

## Never

- Send without approval, on a schedule without fresh approval, or to an address the user has not seen.
- Threaten legal action, or claim penalties or interest beyond the MSME line above, unless the user supplies the contract terms. Legal notices are for the user and their advisers to decide.
- Run `record-sent` for an email that did not go out.
