// Mock data standing in for a real database (MySQL/Postgres/Mongo in production).
export const invoices = [
  { id: "INV-1001", client: "Acme Traders", amount: 125000, gstRate: 18, dueDate: "2026-11-30", status: "paid" },
  { id: "INV-1002", client: "Bluewave Retail", amount: 48000, gstRate: 12, dueDate: "2026-12-05", status: "overdue" },
  { id: "INV-1003", client: "Cresta Foods", amount: 87500, gstRate: 5, dueDate: "2026-12-28", status: "pending" },
  { id: "INV-1004", client: "Delta Logistics", amount: 210000, gstRate: 18, dueDate: "2026-12-10", status: "overdue" },
  { id: "INV-1005", client: "Acme Traders", amount: 64000, gstRate: 18, dueDate: "2027-01-15", status: "pending" },
];

export const complianceCalendar = [
  { filing: "GSTR-1", dueDay: 11, frequency: "monthly", note: "Outward supplies" },
  { filing: "GSTR-3B", dueDay: 20, frequency: "monthly", note: "Summary return and tax payment" },
  { filing: "TDS payment", dueDay: 7, frequency: "monthly", note: "Deposit TDS of previous month" },
];
