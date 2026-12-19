#!/usr/bin/env node
// finops-desk: receivables, GST and compliance for small Indian businesses, from their own exports.
// Reads CSV or .xlsx files (Tally, Zoho Books, Vyapar, Busy, Excel), prints JSON.
// It never sends email and makes no network calls. It writes one file only when asked: `record-sent` appends to
// the reminder log (chase-log.csv). It never edits the user's exports. Needs Node.js 18+.
// lib/ holds the same importer and analytics as the FinOps Desk web app (synced from the repo's lib/).
import fs from "node:fs";
import path from "node:path";
import { importTable, parseCsv, parseDate } from "./lib/csv.js";
import { readXlsx } from "./lib/xlsx.js";
import { buildDataset, dashboard, sortInvoices, agingBuckets, upcomingDeadlines, gstSummary, clientSummary, draftReminder, demoBase, chaseList } from "./lib/core.js";
import { searchNotes, KNOWLEDGE_CHECKED } from "./lib/knowledge.js";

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

const filer = () => {
  if (opts.filer && !["monthly", "quarterly"].includes(opts.filer)) fail("--filer must be monthly or quarterly");
  return opts.filer || "monthly";
};

// ---------- reminder log (chase-log.csv): date, client, stage, invoices, amount, to ----------
const LOG_HEAD = ["date", "client", "stage", "invoices", "amount", "to"];
const logPath = () => opts.log || "chase-log.csv";
function readLog() {
  if (!fs.existsSync(logPath())) return [];
  const [head, ...rows] = parseCsv(fs.readFileSync(logPath(), "utf8"));
  const k = (head || []).map((h) => String(h).trim().toLowerCase());
  return rows.map((r) => Object.fromEntries(k.map((h, i) => [h, String(r[i] ?? "").trim()]))).filter((x) => x.date && x.client);
}
function chaseOptions() {
  const n = (k, d) => (opts[k] === undefined ? d : Number(opts[k]));
  const o = { log: readLog(), cooldownDays: n("cooldown", 7), minAmount: n("min-amount", 0), udyam: opts.udyam || "", payDetails: opts.pay || "" };
  if (!(o.cooldownDays >= 0) || !(o.minAmount >= 0)) fail("--cooldown and --min-amount must be numbers of 0 or more");
  if (o.udyam && !/^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/i.test(o.udyam)) fail(`--udyam "${o.udyam}" does not look like a Udyam number (UDYAM-XX-00-0000000).`);
  return o;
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
// Optional contacts file (customer list / ledger export with email addresses), for exports that carry none.
function loadContacts(ds, warnings) {
  if (!opts.contacts) return;
  const table = readTable(opts.contacts), norm = (h) => String(h ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const h = table.findIndex((r) => r.some((c) => /e ?mail/.test(norm(c))));
  if (h < 0) fail(`${opts.contacts}: no email column found.`);
  const head = table[h].map(norm), col = (re) => head.findIndex((x) => re.test(x));
  const ei = col(/e ?mail/), ci = col(/contact|person/);
  const ni = head.findIndex((x, i) => i !== ei && i !== ci && /customer|client|party|ledger|debtor|company|account|name/.test(x));
  if (ni < 0) fail(`${opts.contacts}: no customer name column found. Found: ${table[h].join(", ")}`);
  const key = (x) => String(x).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const byName = new Map(table.slice(h + 1).filter((r) => r[ni] && r[ei]).map((r) => [key(r[ni]), { email: String(r[ei]).trim(), contact: ci >= 0 ? String(r[ci] ?? "").trim() : "" }]));
  let filled = 0;
  for (const [name, c] of Object.entries(ds.clients)) {
    const m = byName.get(key(name));
    if (m && !c.email) { c.email = m.email; c.contact ||= m.contact; filled++; }
  }
  const missing = Object.entries(ds.clients).filter(([, c]) => !c.email).map(([n]) => n);
  warnings.push(`${opts.contacts}: email added for ${filled} client(s)${missing.length ? `; still no email for ${missing.slice(0, 5).join(", ")}${missing.length > 5 ? ", ..." : ""}` : ""}.`);
}
function dataset() {
  const inv = load("invoices", true), bills = load("bills", false);
  const ds = buildDataset({ invoices: inv.records, bills: bills.records, company: opts.company || "", filer: filer(), state: opts.state || "" }, today);
  const warnings = [...inv.warnings.map((w) => `${inv.file}: ${w}`), ...bills.warnings.map((w) => `${bills.file}: ${w}`)];
  loadContacts(ds, warnings);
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
  deadlines [--count N] [--filer monthly|quarterly] [--state NAME]
                              Upcoming TDS, GSTR-1, GSTR-3B (and PMT-06 / IFF for quarterly QRMP filers)
  remind <invoiceId> [--tone polite|firm]   Draft a payment reminder for one invoice (never sends)
  chase [--cooldown 7] [--min-amount N] [--udyam UDYAM-XX-00-0000000] [--pay "UPI / bank details"]
                              One escalating reminder per overdue client (friendly / firm / final), skipping
                              clients reminded within the cooldown. Drafts only.
  record-sent <client>... | --all   After the user has sent reminders: log them in chase-log.csv
  ask "<question>"            Sourced notes on GST and MSME payment rules (QRMP dates, 45-day rule, ITC 180 days...)
  gst-calc <amount> <rate> [--inclusive]    GST maths with CGST/SGST split
  demo invoices|bills         Print sample data with real-world export headers
Options:
  --invoices <file>   Sales invoices or receivables export, .csv or .xlsx (default: invoices.csv / invoices.xlsx)
  --bills <file>      Purchase bills export, for input tax credit (default: bills.csv / bills.xlsx, optional)
  --contacts <file>   Customer list with email addresses (.csv/.xlsx), for exports without emails
  --company <name>    Business name used to sign reminder drafts
  --filer, --state    Filing frequency and state, for deadlines in summary
  --log <file>        Reminder log for chase / record-sent (default chase-log.csv)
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
  case "deadlines": {
    const f = filer();
    out({ today: buildDataset({}, today).todayISO, filer: f, ...(opts.state ? { state: opts.state } : {}),
      deadlines: upcomingDeadlines(today, Number(opts.count) || 5, { filer: f, state: opts.state || "" }),
      note: `${f === "quarterly" ? "QRMP" : "Monthly-filer"} dates. Composition filers have different dates, and dates can be extended by notification. Verify on the GST portal.` });
    break;
  }
  case "ask": {
    const question = pos.join(" ").trim();
    if (!question) fail('Usage: ask "<question about GST or MSME payment rules>"');
    const notes = searchNotes(question);
    out(notes.length ? { question, notes, knowledgeChecked: KNOWLEDGE_CHECKED, note: "Use a note only if it answers the question directly; if none does, say there is no verified note on this and suggest a CA or the GST portal. General information, not tax advice. Quote the sources, and suggest confirming with a CA for the user's situation." }
      : { question, notes: [], note: "No curated note covers this question. Say so, give only general guidance, and recommend a CA or the official portal." });
    break;
  }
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
  case "chase": {
    const { ds, warnings } = dataset();
    out(withNotes(chaseList(ds, chaseOptions()), warnings));
    break;
  }
  case "record-sent": {
    const { ds } = dataset();
    const list = chaseList(ds, chaseOptions());
    const pick = opts.all ? list.ready : pos.map((name) => list.ready.find((r) => r.client.toLowerCase() === name.toLowerCase()) ?? list.ready.find((r) => r.client.toLowerCase().includes(name.toLowerCase())) ?? fail(`"${name}" is not in the current chase list.`, { ready: list.ready.map((r) => r.client), skipped: list.skipped.map((r) => r.client) }));
    if (!pick.length) fail("Name the clients whose reminders were sent, or pass --all.");
    const q = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    const isNew = !fs.existsSync(logPath());
    const rows = pick.map((r) => [ds.todayISO, r.client, r.stage, r.invoices.join(" "), r.totalOverdue, r.to].map(q).join(","));
    fs.appendFileSync(logPath(), (isNew ? LOG_HEAD.join(",") + "\n" : "") + rows.join("\n") + "\n");
    out({ logged: pick.map((r) => ({ client: r.client, stage: r.stage, tone: r.tone, amount: r.totalOverdue })), log: logPath(), nextReminderNotBefore: buildDataset({}, new Date(today.getTime() + chaseOptions().cooldownDays * 864e5)).todayISO });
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
