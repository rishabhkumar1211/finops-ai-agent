// Tool definitions shared by the MCP server (and therefore the agent). All read-only except
// drafting, which only produces text: nothing is ever sent or modified by the AI.
import { z } from "zod";
import { getInvoices, clients, inr, todayISO } from "./data.js";
import { agingBuckets, upcomingDeadlines, gstSummary, clientSummary } from "./analytics.js";

export const tools = [
  {
    name: "list_invoices",
    description: "List sales invoices. Optional filters: status (paid, pending, overdue), client name (partial match), limit.",
    schema: { status: z.enum(["paid", "pending", "overdue"]).optional(), client: z.string().optional(), limit: z.number().int().min(1).max(50).optional() },
    run: ({ status, client, limit }) => {
      let rows = getInvoices();
      if (status) rows = rows.filter((i) => i.status === status);
      if (client) rows = rows.filter((i) => i.client.toLowerCase().includes(client.toLowerCase()));
      rows.sort((a, b) => b.daysOverdue - a.daysOverdue || a.dueDate.localeCompare(b.dueDate));
      const total = rows.reduce((s, i) => s + i.total, 0);
      return { today: todayISO(), count: rows.length, totalAmountInclGst: +total.toFixed(2), invoices: rows.slice(0, limit ?? 20) };
    },
  },
  {
    name: "get_invoice",
    description: "Get full details of one invoice by ID, e.g. INV-2403.",
    schema: { id: z.string() },
    run: ({ id }) => getInvoices().find((i) => i.id.toLowerCase() === id.toLowerCase()) ?? { error: `Invoice ${id} not found` },
  },
  {
    name: "get_client_summary",
    description: "Billing and payment behaviour for one client: totals, outstanding, overdue invoices, average delay and risk level.",
    schema: { client: z.string() },
    run: ({ client }) => clientSummary(client) ?? { error: `No client matching "${client}"`, knownClients: Object.keys(clients) },
  },
  {
    name: "receivables_aging",
    description: "Accounts receivable aging: unpaid invoice totals bucketed by how late they are.",
    schema: {},
    run: () => ({ today: todayISO(), buckets: agingBuckets() }),
  },
  {
    name: "calculate_gst",
    description: "Calculate GST for an amount at a rate. Set inclusive=true if the amount already includes GST.",
    schema: { amount: z.number().positive(), rate: z.number().min(0).max(28), inclusive: z.boolean().optional() },
    run: ({ amount, rate, inclusive }) => {
      const base = inclusive ? amount / (1 + rate / 100) : amount;
      const gst = base * rate / 100;
      const r = (n) => +n.toFixed(2);
      return { baseAmount: r(base), rate, gst: r(gst), cgst: r(gst / 2), sgst: r(gst / 2), total: r(base + gst), note: "Intra-state split shown; inter-state supplies use IGST (= total GST)." };
    },
  },
  {
    name: "gst_summary",
    description: "GST position for a month (YYYY-MM, default current month): output GST on sales, input tax credit from vendor bills, net payable.",
    schema: { month: z.string().regex(/^\d{4}-\d{2}$/).optional() },
    run: ({ month }) => gstSummary(month),
  },
  {
    name: "compliance_deadlines",
    description: "Upcoming statutory filing deadlines (TDS, GSTR-1, GSTR-3B) with days remaining.",
    schema: { count: z.number().int().min(1).max(9).optional() },
    run: ({ count }) => ({ today: todayISO(), deadlines: upcomingDeadlines(undefined, count ?? 5), note: "Dates can change by government notification. Verify on the official portal." }),
  },
  {
    name: "draft_payment_reminder",
    description: "Draft (do not send) a payment reminder email for an overdue or pending invoice. Tone: polite or firm.",
    schema: { invoiceId: z.string(), tone: z.enum(["polite", "firm"]).optional() },
    run: ({ invoiceId, tone }) => {
      const i = getInvoices().find((x) => x.id.toLowerCase() === invoiceId.toLowerCase());
      if (!i) return { error: `Invoice ${invoiceId} not found` };
      if (i.status === "paid") return { error: `${i.id} is already paid (${i.paidDate})` };
      const c = clients[i.client];
      const firm = (tone ?? (i.daysOverdue > 30 ? "firm" : "polite")) === "firm";
      const body = [
        `Dear ${c.contact},`, "",
        firm
          ? `This is a reminder that invoice ${i.id} for ${inr(i.total)} (incl. GST), issued on ${i.issueDate} for "${i.description}", was due on ${i.dueDate} and is now ${i.daysOverdue} days overdue.`
          : `I hope you are well. A quick reminder that invoice ${i.id} for ${inr(i.total)} (incl. GST), issued on ${i.issueDate} for "${i.description}", ${i.daysOverdue > 0 ? `was due on ${i.dueDate}` : `is due on ${i.dueDate}`}.`,
        "", firm ? "Please arrange payment within 5 working days or let us know the expected payment date. Continued delay may affect credit terms on future orders." : "If payment is already on its way, please ignore this note; otherwise we would appreciate it being processed at your earliest convenience.",
        "", "Regards,", "Accounts Team", "Northwind Supplies Pvt Ltd",
      ].join("\n");
      return { to: c.email, subject: `${firm ? "Overdue: " : "Reminder: "}Invoice ${i.id} (${inr(i.total)})`, body, status: "DRAFT, not sent" };
    },
  },
];
