#!/usr/bin/env node
// finops-desk: receivables, GST and compliance for small Indian businesses, from their own exports.
// Reads CSV or .xlsx files (Tally, Zoho Books, Vyapar, Busy, Excel), prints JSON.
// READ-ONLY: it never sends email, never edits files and makes no network calls. Needs Node.js 18+.
// lib/ holds the same importer and analytics as the FinOps Desk web app (synced from the repo's lib/).
import fs from "node:fs";
import path from "node:path";
import { importTable, parseCsv, parseDate } from "./lib/csv.js";
import { readXlsx } from "./lib/xlsx.js";
import { buildDataset, dashboard, sortInvoices, agingBuckets, upcomingDeadlines, gstSummary, clientSummary, draftReminder, demoBase } from "./lib/core.js";

const MAX_BYTES = 20 * 1024 * 1024;
const BOOL = new Set(["inclusive", "all"]);
const argv = process.argv.slice(2);
const cmd = argv[0] || "help";
const pos = [], opts = {};
for (let i = 1; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith("--")) { const k = a.slice(2); opts[k] = BOOL.has(k) || argv[i + 1] === undefined || argv[i + 1].startsWith("--") ? true : argv[++i]; }
  else pos.push(a);
}
const out = (o) => console.log(JSON.stringify(o, null, 2));
const fail = (msg, extra = {}) => { console.error(JSON.stringify({ error: msg, ...extra }, null, 2)); process.exit(1); };

let today = new Date(); today.setHours(0, 0, 0, 0);
if (opts.today) {
  const iso = parseDate(String(opts.today));
  if (!iso) fail(`Bad --today "${opts.today}". Use YYYY-MM-DD.`);
  const [y, m, d] = iso.split("-").map(Number); today = new Date(y, m - 1, d);
}

// ---------- reading the user's files ----------
function findDefault(kind) {
  for (const ext of [".csv", ".xlsx"]) if (fs.existsSync(kind + ext)) return kind + ext;
  return null;
}
function readTable(file) {
  if (!fs.existsSync(file)) fail(`File not found: ${file}`);
  if (fs.statSync(file).size > MAX_BYTES) fail(`${file} is larger than 20 MB. Export a shorter date range.`);
  const ext = path.extname(file).toLowerCase();
  if (ext === ".xls") fail(`${file} is an old .xls file. Open it in Excel or LibreOffice and save it as .xlsx or .csv, then try again.`);
  try { return ext === ".xlsx" ? readXlsx(fs.readFileSync(file)) : parseCsv(fs.readFileSync(file, "utf8")); }
  catch (e) { fail(`Could not read ${file}: ${e.message}`); }
}
function load(kind, required) {
  const file = opts[kind] || findDefault(kind);
  if (!file) {
    if (!required) return { file: null, records: [], warnings: [], skipped: [] };
    fail(`No ${kind} file given. Pass --${kind} <file.csv|file.xlsx> with the user's export, or try sample data: node finops.mjs demo ${kind} > ${kind}.csv`);
  }
  const res = importTable(readTable(file), kind);
  if (res.fatal) fail(`${file}: ${res.fatal}`, { hint: "See references/data-format.md for the column names this skill recognises.", columnsFound: res.columns });
  return { file, ...res };
}
function dataset() {
  const inv = load("invoices", true), bills = load("bills", false);
  const ds = buildDataset({ invoices: inv.records, bills: bills.records, company: opts.company || "" }, today);
  const warnings = [...inv.warnings.map((w) => `${inv.file}: ${w}`), ...bills.warnings.map((w) => `${bills.file}: ${w}`)];
  return { ds, inv, bills, warnings };
}
// Every answer carries the import warnings, so the agent can't quote numbers without their caveats.
const withNotes = (o, warnings) => (warnings.length ? { ...o, dataWarnings: warnings } : o);
const slim = (i) => ({ id: i.id, client: i.client, description: i.description, total: i.total, outstanding: i.outstanding, issueDate: i.issueDate,
  dueDate: i.dueDate, paidDate: i.paidDate, status: i.status, daysOverdue: i.daysOverdue, partiallyPaid: i.partiallyPaid });

// ---------- demo data (realistic export headers, dates relative to --today) ----------
const q = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
function demoCsv(kind) {
  const base = demoBase(today);
  if (kind === "bills") return ["Bill No,Supplier,Taxable Value,GST %,Bill Date", ...base.bills.map((b) => [b.id, b.vendor, b.amount, b.gstRate, b.billDate].map(q).join(","))].join("\n");
  return ["Voucher No,Party Name,Narration,Taxable Value,GST %,Date,Due On,Received On,Party Email,Contact Person",
    ...base.invoices.map((i) => [i.id, i.client, i.description, i.amount, i.gstRate, i.issueDate, i.dueDate, i.paidDate || "", i.email, i.contact].map(q).join(","))].join("\n");
}

const HELP = `finops-desk (read-only). Usage: node finops.mjs <command> [options]
  check                       What was read from the files: columns matched, rows used, rows skipped and why
  summary                     Outstanding, overdue, collected this month, aging, who to chase, GST, deadlines
  list [--status overdue|pending|paid] [--client NAME] [--limit N]
  aging                       Unpaid balances bucketed by how late they are
  client <name>               Billing and payment behaviour for one client, with a risk level
  gst [--month YYYY-MM]       Output GST on sales, input credit from bills, net payable
  deadlines [--count N]       Upcoming TDS / GSTR-1 / GSTR-3B dates (monthly filers)
  remind <invoiceId> [--tone polite|firm]   Draft a payment reminder (never sends)
  gst-calc <amount> <rate> [--inclusive]    GST maths with CGST/SGST split
  demo invoices|bills         Print sample data with real-world export headers
Options:
  --invoices <file>   Sales invoices or receivables export, .csv or .xlsx (default: invoices.csv / invoices.xlsx)
  --bills <file>      Purchase bills export, for input tax credit (default: bills.csv / bills.xlsx, optional)
  --company <name>    Business name used to sign reminder drafts
  --today YYYY-MM-DD  Report as of this date`;

switch (cmd) {
  case "help": case "--help": console.log(HELP); break;
  case "demo": console.log(demoCsv(pos[0] === "bills" ? "bills" : "invoices")); break;
  case "gst-calc": {
    const amount = Number(pos[0]), rate = Number(pos[1]);
    if (!(amount > 0) || !(rate >= 0 && rate <= 40)) fail("Usage: gst-calc <amount> <rate 0-40> [--inclusive]");
    const base = opts.inclusive ? amount / (1 + rate / 100) : amount, g = base * rate / 100, r = (n) => +n.toFixed(2);
    out({ baseAmount: r(base), rate, gst: r(g), cgst: r(g / 2), sgst: r(g / 2), igst: r(g), total: r(base + g), note: "CGST + SGST apply to intra-state supply; IGST (= total GST) to inter-state supply." });
    break;
  }
  case "deadlines":
    out({ today: buildDataset({}, today).todayISO, deadlines: upcomingDeadlines(today, Number(opts.count) || 5),
      note: "Monthly-filer dates. QRMP and composition filers have different dates, and dates can move by government notification. Verify on the official portal." });
    break;
  case "check": {
    const { ds, inv, bills } = dataset();
    const report = (r, kind) => r.file && {
      file: r.file, headerLine: r.headerLine, columnsMatched: r.columns, columnsIgnored: r.unknownColumns, rowsUsed: r.records.length,
      rowsSkipped: r.skipped.length, skipped: r.skipped.slice(0, 20), warnings: r.warnings,
      dateRange: r.records.length ? [r.records.map((x) => x[kind === "invoices" ? "issueDate" : "billDate"]).sort()[0], r.records.map((x) => x[kind === "invoices" ? "issueDate" : "billDate"]).sort().at(-1)] : null,
    };
    out({ today: ds.todayISO, invoices: report(inv, "invoices"), bills: report(bills, "bills") || "No bills file. GST input credit will be 0.",
      totals: { invoices: ds.invoices.length, clients: Object.keys(ds.clients).length, outstanding: dashboard(ds).kpis.outstanding } });
    break;
  }
  case "summary": case "list": case "aging": case "client": case "gst": case "remind": {
    const { ds, warnings } = dataset();
    if (cmd === "summary") {
      const d = dashboard(ds);
      out(withNotes({ today: ds.todayISO, ...d.kpis, aging: d.aging,
        chaseFirst: d.topOverdue.map((i) => ({ id: i.id, client: i.client, outstanding: i.outstanding, daysOverdue: i.daysOverdue })),
        gstThisMonth: d.gst, deadlines: d.deadlines }, warnings));
    } else if (cmd === "list") {
      let rows = ds.invoices.filter((i) => (!opts.status || i.status === opts.status) && (!opts.client || i.client.toLowerCase().includes(String(opts.client).toLowerCase())));
      rows = sortInvoices(rows);
      out(withNotes({ today: ds.todayISO, count: rows.length, totalOutstanding: +rows.reduce((s, i) => s + i.outstanding, 0).toFixed(2),
        invoices: rows.slice(0, Number(opts.limit) || 50).map(slim) }, warnings));
    } else if (cmd === "aging") out(withNotes({ today: ds.todayISO, buckets: agingBuckets(ds) }, warnings));
    else if (cmd === "gst") out(withNotes(gstSummary(ds, opts.month), warnings));
    else if (cmd === "client") {
      if (!pos[0]) fail("Usage: client <name>");
      const c = clientSummary(ds, pos[0]);
      if (!c) fail(`No client matching "${pos[0]}".`, { clients: Object.keys(ds.clients).slice(0, 50) });
      const gstin = ds.invoices.find((i) => i.client === c.client && i.gstin)?.gstin;
      out(withNotes({ ...c, ...(gstin ? { gstin } : {}) }, warnings));
    } else {
      if (!pos[0]) fail("Usage: remind <invoiceId> [--tone polite|firm]");
      if (opts.tone && !["polite", "firm"].includes(opts.tone)) fail("--tone must be polite or firm");
      const r = draftReminder(ds, pos[0], opts.tone);
      if (r.error) fail(r.error); else out(withNotes(r, warnings));
    }
    break;
  }
  default: fail(`Unknown command "${cmd}". Run: node finops.mjs help`);
}
