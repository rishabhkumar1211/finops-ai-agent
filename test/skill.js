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

// Clear errors.
assert.ok(runErr("summary", "--invoices", "nope.csv").error.includes("not found"));
assert.ok(runErr("remind", "INV-000103", "--invoices", path.join(FX, "zoho-invoices.csv")).error.includes("already paid"));
fs.writeFileSync(path.join(dir, "x.xls"), "x"); assert.ok(runErr("summary", "--invoices", path.join(dir, "x.xls")).error.includes(".xls"));
assert.ok(run("gst-calc", "1180", "18", "--inclusive").gst === 180);
console.log("skill tests passed");
