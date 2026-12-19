// Runs the packaged skill CLI the way a buyer's agent would, on real-world export layouts.
import assert from "node:assert";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CLI = path.resolve("skill/finops-desk/scripts/finops.mjs");
const FX = path.resolve("test/fixtures");
const T = ["--today", "2026-12-19"];
const run = (...args) => JSON.parse(execFileSync("node", [CLI, ...args, ...T], { encoding: "utf8" }));
const runErr = (...args) => { const r = spawnSync("node", [CLI, ...args, ...T], { encoding: "utf8" }); assert.notEqual(r.status, 0); return JSON.parse(r.stderr); };

// Repo sample (accounting-style headers, DD/MM/YYYY dates).
let s = run("summary", "--invoices", "examples/sample-sales-register.csv", "--bills", "examples/sample-purchase-register.csv");
assert.equal(s.openCount, 12); assert.equal(s.outstanding, 1452270); assert.ok(s.chaseFirst.length > 0); assert.ok(s.gstThisMonth.hasBills);

// Tally Bills Receivable as .xlsx: title rows, Excel dates, partial balance, Grand Total footer.
s = run("check", "--invoices", path.join(FX, "tally-bills-receivable.xlsx"));
assert.equal(s.invoices.headerLine, 4); assert.equal(s.invoices.rowsUsed, 2); assert.equal(s.invoices.rowsSkipped, 0); assert.equal(s.totals.outstanding, 295300);
s = run("client", "acme", "--invoices", path.join(FX, "tally-bills-receivable.xlsx"));
assert.equal(s.outstanding, 47500);

// Tally Sales Register: split CGST/SGST/IGST, Particulars = party, GSTIN, no payment data -> warning.
s = run("list", "--invoices", path.join(FX, "tally-sales-register.csv"));
assert.equal(s.invoices[0].total + s.invoices[1].total, 395300);
assert.ok(s.dataWarnings.some((w) => w.includes("no payment information")));
assert.equal(run("client", "delta", "--invoices", path.join(FX, "tally-sales-register.csv")).gstin, "29AABCD5678K1Z2");

// Zoho Books: ₹ amounts, balance, Paid status, Void invoice left out.
s = run("check", "--invoices", path.join(FX, "zoho-invoices.csv"));
assert.equal(s.invoices.rowsUsed, 3); assert.equal(s.totals.outstanding, 101260);
assert.ok(s.invoices.skipped[0].reason.includes("void"));
const r = run("remind", "INV-000101", "--invoices", path.join(FX, "zoho-invoices.csv"), "--company", "Northwind Supplies");
assert.ok(r.body.includes("₹1,47,500 (incl. GST), dated 18 Oct 2026") && r.body.includes("₹47,500 is still outstanding")); assert.ok(r.body.endsWith("Accounts Team, Northwind Supplies")); assert.equal(r.status, "DRAFT, not sent");

// Demo data round-trips through the importer.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "finops-"));
fs.writeFileSync(path.join(dir, "invoices.csv"), execFileSync("node", [CLI, "demo", "invoices", ...T], { encoding: "utf8" }));
s = JSON.parse(execFileSync("node", [CLI, "summary", ...T], { cwd: dir, encoding: "utf8" }));
assert.ok(s.openCount > 0 && !s.dataWarnings);

// Chase: one email per client, escalation, cooldown via the log, record-sent writes only the log.
const cdir = fs.mkdtempSync(path.join(os.tmpdir(), "finops-chase-"));
fs.copyFileSync(path.join(dir, "invoices.csv"), path.join(cdir, "invoices.csv"));
const inC = (args, today = "2026-12-19") => JSON.parse(execFileSync("node", [CLI, ...args, "--today", today], { cwd: cdir, encoding: "utf8" }));
let c = inC(["chase", "--udyam", "UDYAM-MH-01-0001234", "--pay", "UPI northwind@okhdfc"]);
assert.ok(c.ready.length >= 3); assert.equal(c.ready[0].tone, "final notice");
assert.ok(c.ready[0].body.includes("MSMED Act") && c.ready[0].body.includes("UPI northwind@okhdfc"));
assert.ok(!c.ready.find((r) => r.tone === "friendly").body.includes("MSMED Act")); // legal line only from the firm stage
const first = c.ready.find((r) => r.tone === "friendly").client;
inC(["record-sent", first]);
assert.ok(fs.readFileSync(path.join(cdir, "chase-log.csv"), "utf8").includes(first));
c = inC(["chase"]); assert.ok(c.skipped.some((s) => s.client === first && s.nextOn === "2026-12-26"));
c = inC(["chase"], "2026-12-27"); assert.equal(c.ready.find((r) => r.client === first).tone, "firm"); // unanswered -> escalates
assert.deepEqual(fs.readdirSync(cdir).sort(), ["chase-log.csv", "invoices.csv"]);
assert.ok(runErr("chase", "--udyam", "12345", "--invoices", path.join(cdir, "invoices.csv")).error.includes("Udyam"));

// Contacts file fills emails missing from a Tally outstanding report.
c = run("chase", "--invoices", path.join(FX, "tally-bills-receivable.xlsx"), "--contacts", path.join(FX, "tally-debtors-contacts.xlsx"));
assert.ok(c.ready.every((r) => !r.needsEmail)); assert.ok(c.ready.find((r) => r.client === "Delta Logistics").body.startsWith("Dear Sanjay Verma"));

// Rules lookup: sourced notes, and nothing (not a guess) for questions it does not cover.
const a = run("ask", "client paying after 60 days can I charge interest");
assert.equal(a.notes[0].id, "msme-delayed-payment"); assert.ok(a.notes[0].sources[0].startsWith("https://"));
assert.equal(run("ask", "what is the gst rate on shoes").notes.length, 0);
const dl = run("deadlines", "--filer", "quarterly", "--state", "Karnataka", "--count", "12");
assert.ok(dl.deadlines.some((d) => d.filing === "GSTR-3B (quarterly)" && d.dueDate === "2027-01-22"));
assert.ok(dl.deadlines.some((d) => d.filing === "PMT-06 tax payment" && d.dueDate === "2026-12-25"));
assert.ok(JSON.parse(execFileSync("node", [CLI, "deadlines", "--today", "2027-04-02"], { encoding: "utf8" })).deadlines.some((d) => d.filing === "TDS payment" && d.dueDate === "2027-04-30"));

// Clear errors.
assert.ok(runErr("summary", "--invoices", "nope.csv").error.includes("not found"));
assert.ok(runErr("remind", "INV-000103", "--invoices", path.join(FX, "zoho-invoices.csv")).error.includes("already paid"));
fs.writeFileSync(path.join(dir, "x.xls"), "x"); assert.ok(runErr("summary", "--invoices", path.join(dir, "x.xls")).error.includes(".xls"));
assert.ok(run("gst-calc", "1180", "18", "--inclusive").gst === 180);
console.log("skill tests passed");
