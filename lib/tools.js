// MCP tools over ONE dataset (the user's uploaded data). All read-only; drafting only produces text.
import { z } from "zod";
import { sortInvoices, agingBuckets, upcomingDeadlines, gstSummary, clientSummary, inr } from "./core.js";

export function makeTools(ds) {
  const find = (id) => ds.invoices.find((i) => i.id.toLowerCase() === String(id).toLowerCase());
  const slim = (i) => ({ id: i.id, client: i.client, description: i.description, total: i.total, outstanding: i.outstanding, gstRate: i.gstRate, issueDate: i.issueDate, dueDate: i.dueDate, paidDate: i.paidDate, status: i.status, daysOverdue: i.daysOverdue, partiallyPaid: i.partiallyPaid });
  return [
    {
      name: "list_invoices",
      description: "List sales invoices, most overdue first. Optional filters: status (paid, pending, overdue), client name (partial match), limit.",
      schema: { status: z.enum(["paid", "pending", "overdue"]).optional(), client: z.string().optional(), limit: z.number().int().min(1).max(50).optional() },
      run: ({ status, client, limit }) => {
        let rows = ds.invoices;
        if (status) rows = rows.filter((i) => i.status === status);
        if (client) rows = rows.filter((i) => i.client.toLowerCase().includes(client.toLowerCase()));
        rows = sortInvoices(rows);
        return { today: ds.todayISO, count: rows.length, totalOutstanding: +rows.reduce((s, i) => s + i.outstanding, 0).toFixed(2), invoices: rows.slice(0, limit ?? 20).map(slim) };
      },
    },
    { name: "get_invoice", description: "Full details of one invoice by ID.", schema: { id: z.string() }, run: ({ id }) => { const i = find(id); return i ? { ...slim(i), amountBeforeGst: i.amount, gstAmount: i.gstAmount } : { error: `Invoice ${id} not found` }; } },
    { name: "get_client_summary", description: "Billing and payment behaviour for one client: totals, outstanding, overdue invoices, average delay, risk level.", schema: { client: z.string() },
      run: ({ client }) => clientSummary(ds, client) ?? { error: `No client matching "${client}"`, knownClients: Object.keys(ds.clients).slice(0, 30) } },
    { name: "receivables_aging", description: "Accounts receivable aging: unpaid totals bucketed by how late they are.", schema: {}, run: () => ({ today: ds.todayISO, buckets: agingBuckets(ds) }) },
    { name: "calculate_gst", description: "Calculate GST for an amount at a rate. Set inclusive=true if the amount already includes GST.",
      schema: { amount: z.number().positive(), rate: z.number().min(0).max(40), inclusive: z.boolean().optional() },
      run: ({ amount, rate, inclusive }) => { const base = inclusive ? amount / (1 + rate / 100) : amount, g = base * rate / 100, r = (n) => +n.toFixed(2);
        return { baseAmount: r(base), rate, gst: r(g), cgst: r(g / 2), sgst: r(g / 2), total: r(base + g), note: "CGST+SGST for intra-state supply; IGST (= total GST) for inter-state." }; } },
    { name: "gst_summary", description: "GST position for a month (YYYY-MM, default current month): output GST on sales, input credit from uploaded vendor bills, net payable.", schema: { month: z.string().regex(/^\d{4}-\d{2}$/).optional() }, run: ({ month }) => gstSummary(ds, month) },
    { name: "compliance_deadlines", description: "Upcoming statutory filing deadlines (TDS, GSTR-1, GSTR-3B) with days remaining.", schema: { count: z.number().int().min(1).max(9).optional() },
      run: ({ count }) => ({ today: ds.todayISO, deadlines: upcomingDeadlines(ds.today, count ?? 5), note: "Dates can change by notification and differ for QRMP/composition filers. Verify on the official portal." }) },
    {
      name: "draft_payment_reminder",
      description: "Draft (never send) a payment reminder email for an unpaid invoice. Tone: polite or firm.",
      schema: { invoiceId: z.string(), tone: z.enum(["polite", "firm"]).optional() },
      run: ({ invoiceId, tone }) => {
        const i = find(invoiceId);
        if (!i) return { error: `Invoice ${invoiceId} not found` };
        if (i.outstanding <= 0) return { error: `${i.id} is already paid` };
        const c = ds.clients[i.client] || {}, firm = (tone ?? (i.daysOverdue > 30 ? "firm" : "polite")) === "firm";
        const what = `invoice ${i.id}${i.partiallyPaid ? ` (balance ${inr(i.outstanding)} of ${inr(i.total)})` : ` for ${inr(i.total)}`} (incl. GST), issued on ${i.issueDate}${i.description ? ` for "${i.description}"` : ""}`;
        const body = [`Dear ${c.contact || "Sir/Madam"},`, "",
          firm ? `This is a reminder that ${what}, was due on ${i.dueDate} and is now ${i.daysOverdue} days overdue.` : `I hope you are well. A quick reminder that ${what}, ${i.daysOverdue > 0 ? `was due on ${i.dueDate}` : `is due on ${i.dueDate}`}.`, "",
          firm ? "Please arrange payment within 5 working days or let us know the expected payment date. Continued delay may affect credit terms on future orders." : "If payment is already on its way, please ignore this note; otherwise we would appreciate it being processed at your earliest convenience.",
          "", "Regards,", ds.company ? `Accounts Team, ${ds.company}` : "Accounts Team"].join("\n");
        return { to: c.email || "(no email on file)", subject: `${firm ? "Overdue: " : "Reminder: "}Invoice ${i.id} (${inr(i.outstanding)})`, body, status: "DRAFT, not sent" };
      },
    },
  ];
}
