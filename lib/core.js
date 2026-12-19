// Pure analytics over a dataset. No Node-only APIs, so it runs in the browser (dashboard) and on the server (agent tools).
const DAY = 864e5;
const pad = (n) => String(n).padStart(2, "0");
export const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const toDate = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const r2 = (n) => +Number(n).toFixed(2);
export const inr = (n) => "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });

// base: { invoices: [...importer records], bills: [...], company?: string }
export function buildDataset(base, today = startOfToday()) {
  const invoices = (base.invoices || []).map((i) => {
    const late = i.outstanding > 0 && toDate(i.dueDate) < today ? Math.round((today - toDate(i.dueDate)) / DAY) : 0;
    return { ...i, status: i.outstanding <= 0 ? "paid" : late > 0 ? "overdue" : "pending", daysOverdue: late, partiallyPaid: !i.paid && i.outstanding > 0 && i.outstanding < i.total };
  });
  const clients = {};
  for (const i of invoices) { const c = (clients[i.client] ||= { email: "", contact: "" }); c.email ||= i.email; c.contact ||= i.contact; }
  return { today, todayISO: isoOf(today), company: base.company || "", invoices, bills: base.bills || [], clients };
}

export function sortInvoices(rows) { return [...rows].sort((a, b) => b.daysOverdue - a.daysOverdue || a.dueDate.localeCompare(b.dueDate)); }

export function agingBuckets(ds) {
  const b = [["current", "Not yet due"], ["1-30", "1–30 days late"], ["31-60", "31–60 days late"], ["61+", "61+ days late"]].map(([key, label]) => ({ key, label, amount: 0, count: 0 }));
  for (const i of ds.invoices.filter((x) => x.outstanding > 0)) {
    const k = i.daysOverdue === 0 ? 0 : i.daysOverdue <= 30 ? 1 : i.daysOverdue <= 60 ? 2 : 3;
    b[k].amount += i.outstanding; b[k].count++;
  }
  return b.map((x) => ({ ...x, amount: r2(x.amount) }));
}

export function upcomingDeadlines(today, count = 3) {
  const F = [["TDS payment", 7, "Deposit TDS deducted in the previous month"], ["GSTR-1", 11, "Outward supplies (monthly filers)"], ["GSTR-3B", 20, "Summary return and tax payment"]];
  const out = [];
  for (let m = 0; m < 3; m++) for (const [filing, day, note] of F) {
    const d = new Date(today.getFullYear(), today.getMonth() + m, day);
    if (d >= today) out.push({ filing, note, dueDate: isoOf(d), daysLeft: Math.round((d - today) / DAY) });
  }
  return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, count);
}

export function gstSummary(ds, month) {
  const ym = month || ds.todayISO.slice(0, 7);
  const sales = ds.invoices.filter((i) => i.issueDate.startsWith(ym)), buys = ds.bills.filter((b) => b.billDate.startsWith(ym));
  const output = sales.reduce((s, i) => s + i.gstAmount, 0), input = buys.reduce((s, b) => s + b.gstAmount, 0);
  return { month: ym, invoicesCount: sales.length, billsCount: buys.length, taxableSales: r2(sales.reduce((s, i) => s + i.amount, 0)),
    outputGst: r2(output), inputTaxCredit: r2(input), netGstPayable: r2(output - input), hasBills: ds.bills.length > 0,
    note: !ds.bills.length ? "No vendor bills were uploaded, so input tax credit is 0 and net GST is overstated. Indicative only."
      : output < input ? "Negative net means input credit exceeds output GST; the surplus is normally carried forward. Verify with your CA." : "Indicative figures. Reconcile with the GST portal before filing." };
}

export function clientSummary(ds, name) {
  const key = Object.keys(ds.clients).find((c) => c.toLowerCase() === String(name).toLowerCase()) || Object.keys(ds.clients).find((c) => c.toLowerCase().includes(String(name).toLowerCase()));
  if (!key) return null;
  const rows = ds.invoices.filter((i) => i.client === key), late = rows.filter((i) => i.status === "overdue");
  const delays = rows.filter((i) => i.paidDate).map((i) => Math.round((toDate(i.paidDate) - toDate(i.dueDate)) / DAY));
  return { client: key, ...ds.clients[key], invoices: rows.length, totalBilled: r2(rows.reduce((s, i) => s + i.total, 0)),
    outstanding: r2(rows.reduce((s, i) => s + i.outstanding, 0)), overdueAmount: r2(late.reduce((s, i) => s + i.outstanding, 0)), overdueInvoices: late.map((i) => i.id),
    avgDaysPastDueWhenPaid: delays.length ? Math.round(delays.reduce((a, b) => a + b, 0) / delays.length) : null,
    risk: late.some((i) => i.daysOverdue > 45) ? "high" : late.length ? "medium" : "low" };
}

// Draft (never send) a payment reminder for an unpaid invoice. Returns { error } or { to, subject, body, status }.
export function draftReminder(ds, invoiceId, tone) {
  const i = ds.invoices.find((x) => x.id.toLowerCase() === String(invoiceId).toLowerCase());
  if (!i) return { error: `Invoice ${invoiceId} not found` };
  if (i.outstanding <= 0) return { error: `${i.id} is already paid` };
  const c = ds.clients[i.client] || {}, firm = (tone ?? (i.daysOverdue > 30 ? "firm" : "polite")) === "firm";
  const day = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); };
  const what = `invoice ${i.id} for ${inr(i.total)} (incl. GST), dated ${day(i.issueDate)}${i.description ? ` for "${i.description}"` : ""}`;
  const part = i.partiallyPaid ? ` Thank you for the part payment received; ${inr(i.outstanding)} is still outstanding.` : "";
  const body = [`Dear ${c.contact || "Sir/Madam"},`, "",
    (firm ? `This is a reminder that ${what}, was due on ${day(i.dueDate)} and is now ${i.daysOverdue} days overdue.` : `I hope you are well. A quick reminder that ${what}, ${i.daysOverdue > 0 ? "was" : "is"} due on ${day(i.dueDate)}.`) + part, "",
    firm ? "Please arrange payment within 5 working days or let us know the expected payment date. Continued delay may affect credit terms on future orders." : "If payment is already on its way, please ignore this note; otherwise we would appreciate it being processed at your earliest convenience.",
    "", "Regards,", ds.company ? `Accounts Team, ${ds.company}` : "Accounts Team"].join("\n");
  return { to: c.email || "(no email on file)", subject: `${firm ? "Overdue: " : "Reminder: "}Invoice ${i.id} (${inr(i.outstanding)})`, body, tone: firm ? "firm" : "polite", status: "DRAFT, not sent" };
}

export function dashboard(ds) {
  const open = ds.invoices.filter((i) => i.outstanding > 0), late = ds.invoices.filter((i) => i.status === "overdue");
  const month = ds.todayISO.slice(0, 7), sum = (a, f) => r2(a.reduce((s, i) => s + f(i), 0));
  return {
    kpis: { outstanding: sum(open, (i) => i.outstanding), overdue: sum(late, (i) => i.outstanding), overdueCount: late.length, openCount: open.length,
      collectedThisMonth: sum(ds.invoices.filter((i) => i.paidDate && i.paidDate.startsWith(month)), (i) => i.total), gstPayable: gstSummary(ds).netGstPayable },
    aging: agingBuckets(ds),
    topOverdue: [...late].sort((a, b) => b.outstanding - a.outstanding).slice(0, 4),
    deadlines: upcomingDeadlines(ds.today), gst: gstSummary(ds),
  };
}

export function demoBase(t = startOfToday()) {
  const D = (n) => isoOf(new Date(t.getFullYear(), t.getMonth(), t.getDate() - n));
  const C = { "Acme Traders": ["accounts@acmetraders.example", "Ritu Sharma"], "Bluewave Retail": ["finance@bluewave.example", "Karan Mehta"], "Cresta Foods": ["ap@crestafoods.example", "Neha Kapoor"], "Delta Logistics": ["billing@deltalogistics.example", "Sanjay Verma"], "Evergreen Pharma": ["payables@evergreenpharma.example", "Dr. Anil Rao"], "Fusion Interiors": ["accounts@fusioninteriors.example", "Pooja Nair"], "Greenfield Agro": ["finance@greenfieldagro.example", "Harpreet Singh"], "Horizon Electronics": ["ap@horizonelec.example", "Vikram Joshi"] };
  const seed = [["Acme Traders", "Office stationery, Q4 bulk order", 125000, 18, 62, 30, 35], ["Acme Traders", "Packaging material", 64000, 18, 12, 30, null], ["Bluewave Retail", "Store fixtures", 48000, 12, 58, 30, null], ["Bluewave Retail", "Shelving units", 91000, 12, 20, 30, null], ["Cresta Foods", "Cold storage crates", 87500, 5, 8, 30, null], ["Cresta Foods", "Packaging film", 43200, 5, 75, 30, 6], ["Delta Logistics", "Pallet supply", 210000, 18, 41, 30, null], ["Delta Logistics", "Warehouse racking", 156000, 18, 95, 30, 63], ["Evergreen Pharma", "Sterile packaging", 330000, 12, 25, 45, null], ["Evergreen Pharma", "Labels and cartons", 118000, 12, 70, 45, 12], ["Fusion Interiors", "Display units", 72500, 18, 100, 30, null], ["Fusion Interiors", "Lighting fixtures", 39000, 18, 10, 15, null], ["Greenfield Agro", "Storage bags", 56000, 5, 33, 30, null], ["Greenfield Agro", "Seed trays", 27500, 5, 55, 30, 9], ["Horizon Electronics", "Anti-static packaging", 184000, 18, 16, 30, null], ["Horizon Electronics", "Component trays", 99000, 18, 82, 30, 49], ["Acme Traders", "Pallet wrap", 31000, 18, 3, 30, null], ["Cresta Foods", "Insulated boxes", 64500, 5, 5, 30, null]];
  const invoices = seed.map(([client, description, amount, gstRate, ago, terms, paidAgo], i) => {
    const gstAmount = r2(amount * gstRate / 100), total = r2(amount + gstAmount), paid = paidAgo !== null;
    return { id: `INV-${2401 + i}`, client, description, amount, gstRate, gstAmount, total, issueDate: D(ago), dueDate: D(ago - terms), paidDate: paid ? D(paidAgo) : null, paid, outstanding: paid ? 0 : total, email: C[client][0], contact: C[client][1] };
  });
  const bills = [["Prime Paper Mills", 210000, 12, 14], ["Shakti Plastics", 160000, 18, 9], ["City Transporters", 48000, 5, 6], ["Metro Power Utilities", 38000, 18, 4]].map(([vendor, amount, gstRate, ago], i) => ({ id: `BILL-${701 + i}`, vendor, description: "", amount, gstRate, gstAmount: r2(amount * gstRate / 100), billDate: D(ago) }));
  return { invoices, bills, company: "Northwind Supplies Pvt Ltd (demo)" };
}
