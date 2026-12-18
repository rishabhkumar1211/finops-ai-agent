import { getInvoices } from "../lib/data.js";

export default function handler(req, res) {
  const { status, client, q } = req.query || {};
  let rows = getInvoices();
  if (status) rows = rows.filter((i) => i.status === status);
  if (client) rows = rows.filter((i) => i.client === client);
  if (q) rows = rows.filter((i) => `${i.id} ${i.client} ${i.description}`.toLowerCase().includes(String(q).toLowerCase()));
  rows.sort((a, b) => b.daysOverdue - a.daysOverdue || a.dueDate.localeCompare(b.dueDate));
  res.status(200).json({ count: rows.length, invoices: rows });
}
