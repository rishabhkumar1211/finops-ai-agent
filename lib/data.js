// Demo company: "Northwind Supplies Pvt Ltd" (fictional). Dates are generated relative to today
// so the demo always has realistic overdue / upcoming invoices. Swap this module for a real DB
// (PostgreSQL / MongoDB) in production: everything else only depends on these functions.

export const company = { name: "Northwind Supplies Pvt Ltd", gstin: "07AAAAA0000A1Z5 (demo)", currency: "INR" };

const DAY = 86400000;
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const addDays = (d, n) => new Date(d.getTime() + n * DAY);
const iso = (d) => d.toISOString().slice(0, 10);

export const clients = {
  "Acme Traders": { email: "accounts@acmetraders.example", contact: "Ritu Sharma", city: "Delhi" },
  "Bluewave Retail": { email: "finance@bluewave.example", contact: "Karan Mehta", city: "Gurugram" },
  "Cresta Foods": { email: "ap@crestafoods.example", contact: "Neha Kapoor", city: "Noida" },
  "Delta Logistics": { email: "billing@deltalogistics.example", contact: "Sanjay Verma", city: "Faridabad" },
  "Evergreen Pharma": { email: "payables@evergreenpharma.example", contact: "Dr. Anil Rao", city: "Hyderabad" },
  "Fusion Interiors": { email: "accounts@fusioninteriors.example", contact: "Pooja Nair", city: "Mumbai" },
  "Greenfield Agro": { email: "finance@greenfieldagro.example", contact: "Harpreet Singh", city: "Ludhiana" },
  "Horizon Electronics": { email: "ap@horizonelec.example", contact: "Vikram Joshi", city: "Bengaluru" },
};

// issuedAgo / paidAgo are days before today. paidAgo = null means unpaid.
const seed = [
  ["Acme Traders", "Office stationery, Q4 bulk order", 125000, 18, 62, 30, 35],
  ["Acme Traders", "Packaging material", 64000, 18, 12, 30, null],
  ["Bluewave Retail", "Store fixtures", 48000, 12, 58, 30, null],
  ["Bluewave Retail", "Shelving units", 91000, 12, 20, 30, null],
  ["Cresta Foods", "Cold storage crates", 87500, 5, 8, 30, null],
  ["Cresta Foods", "Packaging film", 43200, 5, 75, 30, 6],
  ["Delta Logistics", "Pallet supply", 210000, 18, 41, 30, null],
  ["Delta Logistics", "Warehouse racking", 156000, 18, 95, 30, 63],
  ["Evergreen Pharma", "Sterile packaging", 330000, 12, 25, 45, null],
  ["Evergreen Pharma", "Labels and cartons", 118000, 12, 70, 45, 12],
  ["Fusion Interiors", "Display units", 72500, 18, 100, 30, null],
  ["Fusion Interiors", "Lighting fixtures", 39000, 18, 10, 15, null],
  ["Greenfield Agro", "Storage bags", 56000, 5, 33, 30, null],
  ["Greenfield Agro", "Seed trays", 27500, 5, 55, 30, 9],
  ["Horizon Electronics", "Anti-static packaging", 184000, 18, 16, 30, null],
  ["Horizon Electronics", "Component trays", 99000, 18, 82, 30, 49],
  ["Acme Traders", "Pallet wrap", 31000, 18, 3, 30, null],
  ["Cresta Foods", "Insulated boxes", 64500, 5, 5, 30, null],
];

// Vendor bills (input tax credit)
const billSeed = [
  ["Prime Paper Mills", "Raw paper stock", 210000, 12, 14],
  ["Shakti Plastics", "Polymer granules", 160000, 18, 9],
  ["City Transporters", "Freight", 48000, 5, 6],
  ["Metro Power Utilities", "Electricity", 38000, 18, 4],
];

export function getInvoices() {
  const today = startOfToday();
  return seed.map(([client, description, amount, gstRate, issuedAgo, terms, paidAgo], i) => {
    const issueDate = addDays(today, -issuedAgo);
    const dueDate = addDays(issueDate, terms);
    const gstAmount = +(amount * gstRate / 100).toFixed(2);
    const paid = paidAgo !== null;
    const daysOverdue = !paid && dueDate < today ? Math.round((today - dueDate) / DAY) : 0;
    return {
      id: `INV-${2401 + i}`, client, description, amount, gstRate, gstAmount,
      total: +(amount + gstAmount).toFixed(2),
      issueDate: iso(issueDate), dueDate: iso(dueDate), termsDays: terms,
      paidDate: paid ? iso(addDays(today, -paidAgo)) : null,
      status: paid ? "paid" : daysOverdue > 0 ? "overdue" : "pending",
      daysOverdue,
    };
  });
}

export function getBills() {
  const today = startOfToday();
  return billSeed.map(([vendor, description, amount, gstRate, ago], i) => ({
    id: `BILL-${701 + i}`, vendor, description, amount, gstRate,
    gstAmount: +(amount * gstRate / 100).toFixed(2), billDate: iso(addDays(today, -ago)),
  }));
}

export const complianceCalendar = [
  { filing: "TDS payment", dueDay: 7, note: "Deposit TDS deducted in the previous month" },
  { filing: "GSTR-1", dueDay: 11, note: "Outward supplies (monthly filers)" },
  { filing: "GSTR-3B", dueDay: 20, note: "Summary return and tax payment" },
];

export const inr = (n) => "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const todayISO = () => iso(startOfToday());
export { addDays, iso, startOfToday, DAY };
