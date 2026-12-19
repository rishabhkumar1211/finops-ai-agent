// MCP tools over ONE dataset (the user's uploaded data). All read-only; drafting only produces text.
import { z } from "zod";
import { sortInvoices, agingBuckets, upcomingDeadlines, gstSummary, clientSummary, draftReminder, chaseList } from "./core.js";
import { searchNotes, KNOWLEDGE_CHECKED } from "./knowledge.js";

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
    { name: "compliance_deadlines", description: "Upcoming statutory filing deadlines (TDS, GSTR-1, GSTR-3B, and PMT-06/IFF for quarterly QRMP filers) with days remaining. Set filer to quarterly for QRMP and state for the exact quarterly GSTR-3B date.",
      schema: { count: z.number().int().min(1).max(12).optional(), filer: z.enum(["monthly", "quarterly"]).optional(), state: z.string().optional() },
      run: ({ count, filer, state }) => ({ today: ds.todayISO, deadlines: upcomingDeadlines(ds.today, count ?? 5, { filer, state }), note: "Dates can be extended by notification. Composition filers have different dates. Verify on the GST portal." }) },
    { name: "chase_list", description: "Who to chase for payment right now: one escalating reminder email per client with overdue invoices (friendly, firm, final notice by lateness), with all their invoices listed. Drafts only; the user sends them.",
      schema: { minAmount: z.number().min(0).optional(), udyam: z.string().optional(), payDetails: z.string().optional() },
      run: ({ minAmount, udyam, payDetails }) => chaseList(ds, { minAmount, udyam, payDetails }) },
    { name: "lookup_rules", description: "Look up curated, sourced notes on Indian GST and MSME payment rules: QRMP and monthly due dates, 22nd vs 24th states, due-date extensions, MSME 45-day rule and interest, Section 43B(h), 180-day ITC reversal. Use before answering any rule question and cite the sources returned.",
      schema: { question: z.string() },
      run: ({ question }) => { const notes = searchNotes(question); return notes.length ? { notes, checked: KNOWLEDGE_CHECKED, note: "Use a note only if it answers the question directly; if none does, say there is no verified note on this and suggest a CA or the GST portal. General information, not tax advice. Rules change by notification; cite the sources and suggest confirming with a CA." } : { notes: [], note: "No curated note covers this. Say so, give only general guidance, and recommend checking with a CA or the official portal." }; } },
    {
      name: "draft_payment_reminder",
      description: "Draft (never send) a payment reminder email for an unpaid invoice. Tone: polite or firm.",
      schema: { invoiceId: z.string(), tone: z.enum(["polite", "firm"]).optional() },
      run: ({ invoiceId, tone }) => draftReminder(ds, invoiceId, tone),
    },
  ];
}
