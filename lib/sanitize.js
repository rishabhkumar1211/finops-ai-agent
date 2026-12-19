// Server-side validation of the dataset the browser sends with a chat request.
import { z } from "zod";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const money = z.number().finite().min(0).max(1e12);
const text = (n) => z.string().max(n).default("");
const invoice = z.object({
  id: z.string().min(1).max(60), client: z.string().min(1).max(120), description: text(200),
  amount: money, gstRate: z.number().finite().min(0).max(100), gstAmount: money, total: money,
  issueDate: date, dueDate: date, paidDate: date.nullable().default(null), paid: z.boolean().default(false), outstanding: money,
  email: text(160), contact: text(120),
});
const bill = z.object({ id: z.string().min(1).max(60), vendor: z.string().min(1).max(120), description: text(200), amount: money, gstRate: z.number().finite().min(0).max(100), gstAmount: money, billDate: date });
export const MAX_INVOICES = 3000, MAX_BILLS = 1500;
const schema = z.object({ invoices: z.array(invoice).min(1).max(MAX_INVOICES), bills: z.array(bill).max(MAX_BILLS).default([]), company: z.string().max(120).default("") });

export function sanitizeBase(data) {
  const r = schema.safeParse(data);
  if (!r.success) { const i = r.error.issues[0]; return { error: `Invalid data (${i.path.join(".")}: ${i.message})` }; }
  return { base: r.data };
}
