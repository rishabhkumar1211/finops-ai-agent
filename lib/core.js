import { QRMP_22ND_STATES } from "./knowledge.js";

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
  return { today, todayISO: isoOf(today), company: base.company || "", filer: base.filer || "monthly", state: base.state || "", invoices, bills: base.bills || [], clients };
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

// filer: "monthly" (default) or "quarterly" (QRMP). state: principal place of business, decides the 22nd/24th GSTR-3B date.
export function upcomingDeadlines(today, count = 3, { filer = "monthly", state = "" } = {}) {
  const out = [];
  const push = (filing, d, note) => { if (d >= today) out.push({ filing, note, dueDate: isoOf(d), daysLeft: Math.round((d - today) / DAY) }); };
  const st = String(state).trim().toLowerCase(), day3b = !st || QRMP_22ND_STATES.includes(st) ? 22 : 24;
  for (let m = 0; m < 4; m++) {
    const y = today.getFullYear(), mo = today.getMonth() + m, at = (d) => new Date(y, mo, d), cal = new Date(y, mo, 1).getMonth(); // 0 = Jan
    push("TDS payment", at(cal === 3 ? 30 : 7), cal === 3 ? "Deposit TDS deducted in March" : "Deposit TDS deducted in the previous month");
    if (filer === "quarterly") {
      if (cal % 3 === 0) { // Jan, Apr, Jul, Oct: returns for the quarter just ended
        push("GSTR-1 (quarterly)", at(13), "Outward supplies for the quarter (QRMP)");
        push("GSTR-3B (quarterly)", at(day3b), st ? `Summary return and tax for the quarter (${day3b === 22 ? "22nd" : "24th"}: ${state})` : "Summary return and tax for the quarter: 22nd in Category X states, 24th elsewhere. Pass the state for the exact date");
      } else { // tax for month 1 and 2 of the quarter
        push("PMT-06 tax payment", at(25), "Monthly tax deposit for the previous month (QRMP)");
        push("IFF (optional)", at(13), "Upload B2B invoices of the previous month so buyers see the credit (QRMP)");
      }
    } else {
      push("GSTR-1", at(11), "Outward supplies (monthly filers)");
      push("GSTR-3B", at(20), "Summary return and tax payment (monthly filers)");
    }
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

// ---------- collections: who to chase now, one escalating email per client ----------
export const CHASE_STAGES = { 1: "friendly", 2: "firm", 3: "final notice" };
const stageFor = (days) => (days > 45 ? 3 : days > 15 ? 2 : 1);

// log: [{ date: "YYYY-MM-DD", client, stage }] of reminders already sent.
// options: cooldownDays (skip clients reminded more recently), minAmount, udyam (sender's Udyam number), payDetails (UPI / bank line).
export function chaseList(ds, { log = [], cooldownDays = 7, minAmount = 0, udyam = "", payDetails = "" } = {}) {
  const byClient = {};
  for (const i of ds.invoices) if (i.status === "overdue") (byClient[i.client] ||= []).push(i);
  const ready = [], skipped = [];
  for (const [client, invs] of Object.entries(byClient)) {
    invs.sort((a, b) => b.daysOverdue - a.daysOverdue);
    const total = r2(invs.reduce((s, i) => s + i.outstanding, 0)), maxDays = invs[0].daysOverdue;
    const past = log.filter((l) => l.client.toLowerCase() === client.toLowerCase()).sort((a, b) => b.date.localeCompare(a.date));
    const last = past[0], daysSince = last ? Math.round((ds.today - toDate(last.date)) / DAY) : null;
    if (total < minAmount) { skipped.push({ client, totalOverdue: total, reason: `below the minimum amount (${inr(minAmount)})` }); continue; }
    if (last && daysSince < cooldownDays) {
      const nextOn = isoOf(new Date(toDate(last.date).getTime() + cooldownDays * DAY));
      skipped.push({ client, totalOverdue: total, lastSent: last.date, nextOn,
        reason: `reminded ${daysSince === 0 ? "today" : daysSince === 1 ? "yesterday" : `${daysSince} days ago`}; next reminder from ${nextOn}` });
      continue;
    }
    // Escalate with lateness, and one step past the last reminder if it went unanswered.
    const stage = Math.min(3, Math.max(stageFor(maxDays), last ? Number(last.stage || 1) + 1 : 1));
    ready.push({ client, ...draftChase(ds, client, invs, total, stage, { udyam, payDetails, timesReminded: past.length }) });
  }
  ready.sort((a, b) => b.stage - a.stage || b.totalOverdue - a.totalOverdue);
  return { today: ds.todayISO, ready, skipped, totalToCollect: r2(ready.reduce((s, x) => s + x.totalOverdue, 0)), status: "DRAFTS, not sent" };
}

function draftChase(ds, client, invs, total, stage, { udyam, payDetails, timesReminded }) {
  const c = ds.clients[client] || {}, day = (iso) => toDate(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const lines = invs.map((i) => `- ${i.id} dated ${day(i.issueDate)}, due ${day(i.dueDate)}: ${inr(i.outstanding)} outstanding (${i.daysOverdue} days overdue)`);
  const one = invs.length === 1;
  const intro = {
    1: `I hope you are well. Our records show the following ${one ? "invoice is" : "invoices are"} now past due:`,
    2: `${timesReminded ? "Following up on our earlier reminder, the" : "The"} following ${one ? "invoice remains" : "invoices remain"} unpaid past the due date:`,
    3: `Despite ${timesReminded ? "our earlier reminders" : "the due date having passed"}, the following ${one ? "invoice remains" : "invoices remain"} unpaid. This is our final reminder before we escalate:`,
  }[stage];
  const ask = {
    1: "If payment is already on its way, please ignore this note. Otherwise we would appreciate payment at your earliest convenience.",
    2: "Please arrange payment within 7 days, or reply with the expected payment date so we can update our records.",
    3: "Please clear the outstanding amount within 7 days of this email. If we do not hear from you, we will have to put further supplies on hold and pursue recovery.",
  }[stage];
  const msme = udyam && stage >= 2 ? `We are a micro/small enterprise registered on Udyam (${udyam}). Under Sections 15 and 16 of the MSMED Act, 2006, payments are due within the agreed period, not exceeding 45 days from acceptance, and delayed amounts carry interest at three times the RBI bank rate.` : "";
  const body = [`Dear ${c.contact || "Sir/Madam"},`, "", intro, "", ...lines, "", `Total outstanding: ${inr(total)} (incl. GST)`, "", ask,
    ...(payDetails ? ["", `Payment details: ${payDetails}`] : []), ...(msme ? ["", msme] : []),
    "", "Regards,", ds.company ? `Accounts Team, ${ds.company}` : "Accounts Team"].join("\n");
  const subject = `${{ 1: "Payment reminder", 2: "Overdue payment", 3: "Final reminder: overdue payment" }[stage]}: ${inr(total)} outstanding${one ? ` (Invoice ${invs[0].id})` : ` (${invs.length} invoices)`}`;
  return { to: c.email || "", needsEmail: !c.email, subject, body, stage, tone: CHASE_STAGES[stage], totalOverdue: total, maxDaysOverdue: invs[0].daysOverdue,
    invoices: invs.map((i) => i.id), timesReminded };
}

export function dashboard(ds) {
  const open = ds.invoices.filter((i) => i.outstanding > 0), late = ds.invoices.filter((i) => i.status === "overdue");
  const month = ds.todayISO.slice(0, 7), sum = (a, f) => r2(a.reduce((s, i) => s + f(i), 0));
  return {
    kpis: { outstanding: sum(open, (i) => i.outstanding), overdue: sum(late, (i) => i.outstanding), overdueCount: late.length, openCount: open.length,
      collectedThisMonth: sum(ds.invoices.filter((i) => i.paidDate && i.paidDate.startsWith(month)), (i) => i.total), gstPayable: gstSummary(ds).netGstPayable },
    aging: agingBuckets(ds),
    topOverdue: [...late].sort((a, b) => b.outstanding - a.outstanding).slice(0, 4),
    deadlines: upcomingDeadlines(ds.today, 3, { filer: ds.filer, state: ds.state }), gst: gstSummary(ds),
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
