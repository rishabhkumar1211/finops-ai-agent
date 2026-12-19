// Pure, dependency-free import layer: CSV text or spreadsheet rows -> validated records + warnings.
// Used in the browser (upload) and on the server (re-validation).

const norm = (h) => String(h ?? "").trim().toLowerCase().replace(/%/g, " percent ").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

export function parseCsv(text) {
  const rows = []; let row = [], cell = "", q = false;
  text = String(text).replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => String(x).trim() !== ""));
}

const ALIASES = {
  invoices: {
    id: ["id", "invoice", "invoice_no", "invoice_number", "invoice_id", "inv_no", "voucher_no", "document_no", "bill_no"],
    client: ["client", "client_name", "customer", "customer_name", "party", "party_name", "buyer"],
    description: ["description", "item", "items", "narration", "particulars", "details", "notes"],
    amount: ["amount", "taxable_value", "taxable_amount", "taxable", "net_amount", "base_amount", "subtotal", "sub_total"],
    gst_rate: ["gst_rate", "gst_percent", "tax_rate", "tax_percent", "rate", "gst_rate_percent"],
    gst_amount: ["gst_amount", "tax_amount", "total_gst", "total_tax", "tax"],
    total: ["total", "invoice_total", "invoice_amount", "total_amount", "gross", "gross_amount", "amount_incl_gst", "grand_total"],
    issue_date: ["issue_date", "invoice_date", "date", "voucher_date", "bill_date"],
    due_date: ["due_date", "payment_due", "due_on", "due"],
    terms: ["terms", "payment_terms", "credit_days", "terms_days", "credit_period"],
    paid_date: ["paid_date", "payment_date", "paid_on", "received_date", "received_on", "settled_on"],
    balance: ["balance", "balance_due", "amount_due", "outstanding", "outstanding_amount", "pending_amount", "due_amount"],
    status: ["status", "payment_status"],
    email: ["client_email", "email", "customer_email", "party_email"],
    contact: ["client_contact", "contact", "contact_person", "contact_name"],
  },
  bills: {
    id: ["id", "bill", "bill_no", "bill_number", "invoice_no", "voucher_no"],
    vendor: ["vendor", "vendor_name", "supplier", "supplier_name", "party", "party_name"],
    description: ["description", "item", "narration", "particulars", "details"],
    amount: ["amount", "taxable_value", "taxable_amount", "taxable", "net_amount", "subtotal"],
    gst_rate: ["gst_rate", "gst_percent", "tax_rate", "tax_percent", "rate"],
    gst_amount: ["gst_amount", "tax_amount", "total_gst", "total_tax", "tax", "itc"],
    total: ["total", "bill_total", "total_amount", "gross", "grand_total"],
    bill_date: ["bill_date", "date", "invoice_date", "voucher_date", "issue_date"],
  },
};

export const num = (v) => {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return isNaN(v) ? NaN : v;
  let s = String(v).trim().replace(/[₹,\s]|rs\.?|inr/gi, "");
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (s.endsWith("%")) s = s.slice(0, -1);
  if (s === "" || !/^-?\d*\.?\d+$/.test(s)) return NaN;
  return neg ? -Number(s) : Number(s);
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n) => String(n).padStart(2, "0");
const valid = (y, m, d) => { const t = new Date(y, m - 1, d); return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null; };
// Accepts YYYY-MM-DD, DD/MM/YYYY (India), DD-Mon-YYYY, JS Dates and Excel serial numbers. Returns YYYY-MM-DD or null.
export function parseDate(v) {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return isNaN(v) ? null : `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  if (typeof v === "number" && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5)); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/); if (m) return valid(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/); if (m) return valid(+m[3], +m[2], +m[1]);
  m = s.match(/^(\d{1,2})[-\s]([A-Za-z]{3,9})[-\s,]*(\d{4})$/);
  if (m) { const mi = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()); return mi >= 0 ? valid(+m[3], mi + 1, +m[1]) : null; }
  return null;
}
const addDaysIso = (isoDate, n) => { const [y, m, d] = isoDate.split("-").map(Number); const t = new Date(y, m - 1, d + n); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };
const r2 = (n) => +Number(n).toFixed(2);

function mapHeaders(headerRow, kind) {
  const idx = {}; const used = new Set();
  const heads = headerRow.map(norm);
  for (const [canon, names] of Object.entries(ALIASES[kind])) {
    for (const name of names) { const i = heads.indexOf(name); if (i >= 0 && !used.has(i)) { idx[canon] = i; used.add(i); break; } }
  }
  return { idx, unknown: headerRow.filter((_, i) => !used.has(i) && String(headerRow[i]).trim()) };
}

// tableRows: array of arrays (first row = header). kind: "invoices" | "bills".
export function importTable(tableRows, kind) {
  const out = { records: [], warnings: [], skipped: [], unknownColumns: [], columns: {} };
  if (!tableRows || tableRows.length < 2) { out.fatal = "The file has no data rows."; return out; }
  const { idx, unknown } = mapHeaders(tableRows[0], kind);
  out.unknownColumns = unknown; out.columns = Object.fromEntries(Object.entries(idx).map(([k, i]) => [k, String(tableRows[0][i]).trim()]));
  const party = kind === "invoices" ? "client" : "vendor", dateKey = kind === "invoices" ? "issue_date" : "bill_date";
  const needMoney = idx.amount === undefined && idx.total === undefined;
  const missing = [];
  if (idx[party] === undefined) missing.push(party === "client" ? "client / customer name" : "vendor / supplier name");
  if (idx[dateKey] === undefined) missing.push(kind === "invoices" ? "invoice date" : "bill date");
  if (needMoney) missing.push("amount or total");
  if (missing.length) { out.fatal = `Could not find column(s): ${missing.join(", ")}. Found: ${tableRows[0].map(String).join(", ")}`; return out; }
  const get = (r, k) => (idx[k] === undefined ? undefined : r[idx[k]]);
  let defaultedDue = 0, noGst = 0;

  tableRows.slice(1).forEach((r, n) => {
    const line = n + 2, skip = (why) => out.skipped.push({ line, reason: why });
    if (!r.some((x) => String(x ?? "").trim() !== "")) return;
    const name = String(get(r, party) ?? "").trim();
    if (!name) return skip(`missing ${party} name`);
    const date = parseDate(get(r, dateKey));
    if (!date) return skip(`unreadable ${dateKey.replace("_", " ")} "${get(r, dateKey) ?? ""}"`);

    let taxable = num(get(r, "amount")), rate = num(get(r, "gst_rate")), gst = num(get(r, "gst_amount")), total = num(get(r, "total"));
    if ([taxable, rate, gst, total].some((x) => Number.isNaN(x))) return skip("a number could not be read");
    if (taxable !== null && rate !== null) gst = taxable * rate / 100;
    else if (taxable !== null && gst !== null) rate = taxable ? gst / taxable * 100 : 0;
    else if (total !== null && rate !== null) { taxable = total / (1 + rate / 100); gst = total - taxable; }
    else if (total !== null && gst !== null) { taxable = total - gst; rate = taxable ? gst / taxable * 100 : 0; }
    else if (total !== null) { taxable = total; gst = 0; rate = 0; noGst++; }
    else if (taxable !== null) { gst = 0; rate = 0; noGst++; }
    if (taxable === null || !(taxable > 0)) return skip("amount is missing or not positive (credit notes are not supported yet)");
    const id = String(get(r, "id") ?? "").trim() || `${kind === "invoices" ? "ROW" : "BILL"}-${line}`;

    if (kind === "bills") {
      return out.records.push({ id, vendor: name, description: String(get(r, "description") ?? "").trim(), amount: r2(taxable), gstRate: r2(rate), gstAmount: r2(gst), billDate: date });
    }
    let due = parseDate(get(r, "due_date"));
    if (!due) {
      const t = num(get(r, "terms"));
      due = addDaysIso(date, t > 0 && t < 400 ? t : 30);
      if (!(t > 0)) defaultedDue++;
    }
    const paidDate = parseDate(get(r, "paid_date"));
    const status = String(get(r, "status") ?? "").trim().toLowerCase();
    const bal = num(get(r, "balance"));
    const totalAmt = r2(taxable + gst);
    let paid = !!paidDate || /^(paid|received|settled|closed|cleared)/.test(status);
    let outstanding = paid ? 0 : bal !== null && !Number.isNaN(bal) ? Math.max(0, Math.min(bal, totalAmt)) : totalAmt;
    if (!paid && bal !== null && bal <= 0) { paid = true; outstanding = 0; }
    out.records.push({ id, client: name, description: String(get(r, "description") ?? "").trim(), amount: r2(taxable), gstRate: r2(rate), gstAmount: r2(gst), total: totalAmt,
      issueDate: date, dueDate: due, paidDate: paidDate || null, paid, outstanding: r2(outstanding),
      email: String(get(r, "email") ?? "").trim(), contact: String(get(r, "contact") ?? "").trim() });
  });

  if (defaultedDue) out.warnings.push(`${defaultedDue} row(s) had no due date or payment terms, so 30 days from the invoice date was assumed.`);
  if (noGst) out.warnings.push(`${noGst} row(s) had no GST information, so GST was treated as 0%. Add a GST rate or GST amount column for GST figures.`);
  const seen = new Set(), dup = [];
  for (const rec of out.records) { if (seen.has(rec.id)) dup.push(rec.id); seen.add(rec.id); }
  if (dup.length) out.warnings.push(`Duplicate IDs found (${[...new Set(dup)].slice(0, 5).join(", ")}${dup.length > 5 ? ", ..." : ""}). Lookups by ID return the first match.`);
  if (out.skipped.length) out.warnings.push(`${out.skipped.length} row(s) were skipped. Details below.`);
  if (!out.records.length && !out.fatal) out.fatal = "No usable rows were found.";
  return out;
}

export const importCsvText = (text, kind) => importTable(parseCsv(text), kind);

export const TEMPLATES = {
  invoices: "invoice_no,customer,description,taxable_value,gst_rate,invoice_date,due_date,paid_date,email,contact\nINV-001,Acme Traders,Packaging material,64000,18,2026-12-01,2026-12-31,,accounts@acme.example,Ritu Sharma\nINV-002,Bluewave Retail,Store fixtures,48000,12,2026-11-05,2026-12-05,2026-12-12,finance@bluewave.example,Karan Mehta\n",
  bills: "bill_no,supplier,taxable_value,gst_rate,bill_date\nB-101,Prime Paper Mills,210000,12,2026-12-04\nB-102,City Transporters,48000,5,2026-12-10\n",
};
