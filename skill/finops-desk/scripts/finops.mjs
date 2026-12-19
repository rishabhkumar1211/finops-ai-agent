#!/usr/bin/env node
// finops-desk: dependency-free CLI for receivables, GST and compliance (India).
// Reads CSV files, prints JSON. READ-ONLY: it never sends email and never edits your files.
// Needs Node.js 18+. Run `node finops.mjs help` for usage.
import fs from "node:fs";

const DAY = 864e5;
const BOOL = new Set(["inclusive"]);
const argv = process.argv.slice(2);
const cmd = argv[0] || "help";
const pos = [], opts = {};
for (let i = 1; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith("--")) {
    const k = a.slice(2);
    opts[k] = BOOL.has(k) || argv[i + 1] === undefined || argv[i + 1].startsWith("--") ? true : argv[++i];
  } else pos.push(a);
}
const fail = (msg) => { console.error(JSON.stringify({ error: msg })); process.exit(1); };
const midnight = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const parseDate = (s, what) => { const d = new Date(s + "T00:00:00"); if (!s || isNaN(d)) fail(`Bad date "${s}" in ${what}. Use YYYY-MM-DD.`); return d; };
const today = opts.today ? parseDate(opts.today, "--today") : midnight(new Date());
const iso = (d) => d.toISOString().slice(0, 10);
const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (d, n) => new Date(d.getTime() + n * DAY);
const r2 = (n) => +Number(n).toFixed(2);
const inr = (n) => "Rs " + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const out = (o) => console.log(JSON.stringify(o, null, 2));

// ---------- CSV ----------
function parseCsv(text) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((x) => x.trim()));
  if (!head) return [];
  const keys = head.map((h) => h.trim().toLowerCase());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}
function readCsv(path, required, label) {
  if (!fs.existsSync(path)) fail(`${label} file not found: ${path}. Pass --${label} <file.csv> or run: node finops.mjs demo ${label} > ${path}`);
  const rows = parseCsv(fs.readFileSync(path, "utf8"));
  const missing = required.filter((k) => !rows.length || !(k in rows[0]));
  if (missing.length) fail(`${label} file is missing columns: ${missing.join(", ")}. See references/data-format.md`);
  return rows;
}

// ---------- data ----------
function loadInvoices() {
  const rows = readCsv(opts.invoices || "invoices.csv", ["id", "client", "amount", "gst_rate", "issue_date", "due_date"], "invoices");
  return rows.map((r, n) => {
    const amount = Number(r.amount), rate = Number(r.gst_rate);
    if (isNaN(amount) || isNaN(rate)) fail(`Row ${n + 2}: amount and gst_rate must be numbers (invoice ${r.id}).`);
    const due = parseDate(r.due_date, `invoice ${r.id}`), paid = r.paid_date ? parseDate(r.paid_date, `invoice ${r.id}`) : null;
    const gst = r2(amount * rate / 100);
    const late = !paid && due < today ? Math.round((today - due) / DAY) : 0;
    return { id: r.id, client: r.client, description: r.description || "", amount, gstRate: rate, gstAmount: gst, total: r2(amount + gst),
      issueDate: r.issue_date, dueDate: r.due_date, paidDate: r.paid_date || null, status: paid ? "paid" : late ? "overdue" : "pending",
      daysOverdue: late, clientEmail: r.client_email || "", clientContact: r.client_contact || "" };
  });
}
function loadBills() {
  if (!opts.bills && !fs.existsSync("bills.csv")) return [];
  return readCsv(opts.bills || "bills.csv", ["id", "vendor", "amount", "gst_rate", "bill_date"], "bills").map((r) => ({
    id: r.id, vendor: r.vendor, amount: Number(r.amount), gstAmount: r2(Number(r.amount) * Number(r.gst_rate) / 100), billDate: r.bill_date }));
}
const sum = (a, f = (x) => x.total) => r2(a.reduce((s, x) => s + f(x), 0));

// ---------- analytics ----------
function aging(inv) {
  const b = [["Not yet due", 0, 0], ["1-30 days late", 0, 0], ["31-60 days late", 0, 0], ["61+ days late", 0, 0]];
  for (const i of inv.filter((x) => x.status !== "paid")) {
    const k = i.daysOverdue === 0 ? 0 : i.daysOverdue <= 30 ? 1 : i.daysOverdue <= 60 ? 2 : 3;
    b[k][1] += i.total; b[k][2]++;
  }
  return b.map(([bucket, amount, count]) => ({ bucket, amount: r2(amount), count }));
}
function gstMonth(inv, bills, month) {
  const ym = month || isoLocal(today).slice(0, 7);
  const sales = inv.filter((i) => i.issueDate.startsWith(ym)), purchases = bills.filter((b) => b.billDate.startsWith(ym));
  const output = sum(sales, (i) => i.gstAmount), input = sum(purchases, (b) => b.gstAmount);
  return { month: ym, invoices: sales.length, bills: purchases.length, taxableSales: sum(sales, (i) => i.amount), outputGst: output,
    inputTaxCredit: input, netGstPayable: r2(output - input), note: output < input ? "Negative net = input credit exceeds output GST; the surplus is normally carried forward. Verify with your CA." : bills.length ? "Indicative. Reconcile with the GST portal before filing." : "No bills.csv found, so input tax credit is 0. Indicative only." };
}
const FILINGS = [["TDS payment", 7, "Deposit TDS deducted in the previous month"], ["GSTR-1", 11, "Outward supplies (monthly filers)"], ["GSTR-3B", 20, "Summary return and tax payment"]];
function deadlines(count = 5) {
  const list = [];
  for (let m = 0; m < 3; m++) for (const [filing, day, note] of FILINGS) {
    const d = new Date(today.getFullYear(), today.getMonth() + m, day);
    if (d >= today) list.push({ filing, dueDate: isoLocal(d), daysLeft: Math.round((d - today) / DAY), note });
  }
  return list.sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, count);
}
function clientSummary(inv, name) {
  const mine = inv.filter((i) => i.client.toLowerCase().includes(String(name).toLowerCase()));
  if (!mine.length) fail(`No client matching "${name}". Clients: ${[...new Set(inv.map((i) => i.client))].join(", ")}`);
  const client = mine[0].client, rows = mine.filter((i) => i.client === client);
  const open = rows.filter((i) => i.status !== "paid"), late = rows.filter((i) => i.status === "overdue");
  const delays = rows.filter((i) => i.paidDate).map((i) => Math.round((new Date(i.paidDate) - new Date(i.dueDate)) / DAY));
  return { client, invoices: rows.length, totalBilled: sum(rows), outstanding: sum(open), overdueAmount: sum(late), overdueInvoices: late.map((i) => i.id),
    avgDaysPastDueWhenPaid: delays.length ? Math.round(delays.reduce((a, b) => a + b, 0) / delays.length) : null,
    risk: late.some((i) => i.daysOverdue > 45) ? "high" : late.length ? "medium" : "low" };
}
function remind(inv, id, tone) {
  const i = inv.find((x) => x.id.toLowerCase() === String(id).toLowerCase());
  if (!i) fail(`Invoice ${id} not found.`);
  if (i.status === "paid") fail(`${i.id} is already paid (${i.paidDate}). No reminder needed.`);
  const firm = (tone || (i.daysOverdue > 30 ? "firm" : "polite")) === "firm";
  const first = firm
    ? `This is a reminder that invoice ${i.id} for ${inr(i.total)} (incl. GST), issued on ${i.issueDate}${i.description ? ` for "${i.description}"` : ""}, was due on ${i.dueDate} and is now ${i.daysOverdue} days overdue.`
    : `I hope you are well. A quick reminder that invoice ${i.id} for ${inr(i.total)} (incl. GST), issued on ${i.issueDate}${i.description ? ` for "${i.description}"` : ""}, ${i.daysOverdue ? `was due on ${i.dueDate}` : `is due on ${i.dueDate}`}.`;
  const second = firm ? "Please arrange payment within 5 working days or tell us the expected payment date. Continued delay may affect credit terms on future orders."
    : "If payment is already on its way, please ignore this note; otherwise we would appreciate it being processed at your earliest convenience.";
  return { status: "DRAFT - not sent. Review before sending.", to: i.clientEmail || "(no client_email in CSV)", subject: `${firm ? "Overdue: " : "Reminder: "}Invoice ${i.id} (${inr(i.total)})`,
    body: [`Dear ${i.clientContact || "Sir/Madam"},`, "", first, "", second, "", "Regards,", "Accounts Team"].join("\n") };
}

// ---------- demo data (dates relative to --today) ----------
function demo(kind) {
  const D = (n) => isoLocal(addDays(today, -n));
  if (kind === "bills") {
    const b = [["BILL-701", "Prime Paper Mills", 210000, 12, 14], ["BILL-702", "Shakti Plastics", 160000, 18, 9], ["BILL-703", "City Transporters", 48000, 5, 6]];
    return "id,vendor,amount,gst_rate,bill_date\n" + b.map(([id, v, a, g, ago]) => [id, v, a, g, D(ago)].join(",")).join("\n");
  }
  const clients = { A: ["Acme Traders", "accounts@acme.example", "Ritu Sharma"], B: ["Bluewave Retail", "finance@bluewave.example", "Karan Mehta"], D: ["Delta Logistics", "billing@delta.example", "Sanjay Verma"], F: ["Fusion Interiors", "accounts@fusion.example", "Pooja Nair"], H: ["Horizon Electronics", "ap@horizon.example", "Vikram Joshi"] };
  const s = [["A", "Bulk stationery", 125000, 18, 62, 30, 6], ["A", "Packaging material", 64000, 18, 12, 30, 0], ["B", "Store fixtures", 48000, 12, 58, 30, 0], ["B", "Shelving units", 91000, 12, 20, 30, 0],
    ["D", "Pallet supply", 210000, 18, 41, 30, 0], ["D", "Warehouse racking", 156000, 18, 95, 30, 63], ["F", "Display units", 72500, 18, 100, 30, 0], ["F", "Lighting fixtures", 39000, 18, 10, 15, 0],
    ["H", "Anti-static packaging", 184000, 18, 16, 30, 0], ["H", "Component trays", 99000, 18, 82, 30, 49]];
  return "id,client,description,amount,gst_rate,issue_date,due_date,paid_date,client_email,client_contact\n" + s.map(([c, d, a, g, ago, terms, paid], n) => {
    const [name, email, contact] = clients[c];
    return [`INV-${2401 + n}`, name, `"${d}"`, a, g, D(ago), isoLocal(addDays(today, -ago + terms)), paid ? D(paid) : "", email, `"${contact}"`].join(",");
  }).join("\n");
}

// ---------- commands ----------
const HELP = `finops-desk (read-only). Usage: node finops.mjs <command> [options]
  summary                     KPIs, aging, top overdue, deadlines, this month's GST
  list [--status overdue|pending|paid] [--client NAME]
  aging                       Receivables aging buckets
  client <name>               Billing and payment behaviour for one client
  gst [--month YYYY-MM]       Output GST, input credit (bills.csv), net payable
  deadlines [--count N]       Upcoming TDS / GSTR-1 / GSTR-3B dates
  remind <invoiceId> [--tone polite|firm]   Draft a payment reminder (never sends)
  gst-calc <amount> <rate> [--inclusive]    GST maths with CGST/SGST split
  demo invoices|bills         Print sample CSV (redirect into invoices.csv / bills.csv)
Options: --invoices <file> (default invoices.csv)  --bills <file> (default bills.csv)  --today YYYY-MM-DD`;

switch (cmd) {
  case "help": case "--help": console.log(HELP); break;
  case "demo": console.log(demo(pos[0] === "bills" ? "bills" : "invoices")); break;
  case "gst-calc": {
    const amount = Number(pos[0]), rate = Number(pos[1]);
    if (!(amount > 0) || isNaN(rate)) fail("Usage: gst-calc <amount> <rate> [--inclusive]");
    const base = opts.inclusive ? amount / (1 + rate / 100) : amount, gst = base * rate / 100;
    out({ baseAmount: r2(base), rate, gst: r2(gst), cgst: r2(gst / 2), sgst: r2(gst / 2), total: r2(base + gst), note: "CGST+SGST for intra-state supply; IGST (= total GST) for inter-state." });
    break;
  }
  case "deadlines": out({ today: isoLocal(today), deadlines: deadlines(Number(opts.count) || 5), note: "Dates can change by government notification. Verify on the official portal." }); break;
  case "list": case "aging": case "summary": case "client": case "gst": case "remind": {
    const inv = loadInvoices();
    if (cmd === "list") {
      let rows = inv.filter((i) => (!opts.status || i.status === opts.status) && (!opts.client || i.client.toLowerCase().includes(String(opts.client).toLowerCase())));
      rows.sort((a, b) => b.daysOverdue - a.daysOverdue || a.dueDate.localeCompare(b.dueDate));
      out({ today: isoLocal(today), count: rows.length, totalInclGst: sum(rows), invoices: rows });
    } else if (cmd === "aging") out({ today: isoLocal(today), buckets: aging(inv) });
    else if (cmd === "client") out(clientSummary(inv, pos[0] ?? fail("Usage: client <name>")));
    else if (cmd === "gst") out(gstMonth(inv, loadBills(), opts.month));
    else if (cmd === "remind") out(remind(inv, pos[0] ?? fail("Usage: remind <invoiceId>"), opts.tone));
    else {
      const open = inv.filter((i) => i.status !== "paid"), late = inv.filter((i) => i.status === "overdue"), ym = isoLocal(today).slice(0, 7);
      out({ today: isoLocal(today), outstanding: sum(open), openInvoices: open.length, overdue: sum(late), overdueInvoices: late.length,
        collectedThisMonth: sum(inv.filter((i) => i.paidDate && i.paidDate.startsWith(ym))), aging: aging(inv),
        chaseFirst: [...late].sort((a, b) => b.total - a.total).slice(0, 5).map((i) => ({ id: i.id, client: i.client, total: i.total, daysOverdue: i.daysOverdue })),
        gstThisMonth: gstMonth(inv, loadBills()), deadlines: deadlines(3) });
    }
    break;
  }
  default: fail(`Unknown command "${cmd}". Run: node finops.mjs help`);
}
