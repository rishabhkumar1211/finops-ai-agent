import { getInvoices, getBills, clients, complianceCalendar, addDays, iso, startOfToday, DAY } from "./data.js";

export function agingBuckets(invoices = getInvoices()) {
  const buckets = [
    { key: "current", label: "Not yet due", amount: 0, count: 0 },
    { key: "1-30", label: "1–30 days late", amount: 0, count: 0 },
    { key: "31-60", label: "31–60 days late", amount: 0, count: 0 },
    { key: "61+", label: "61+ days late", amount: 0, count: 0 },
  ];
  for (const i of invoices.filter((x) => x.status !== "paid")) {
    const b = i.daysOverdue === 0 ? 0 : i.daysOverdue <= 30 ? 1 : i.daysOverdue <= 60 ? 2 : 3;
    buckets[b].amount += i.total; buckets[b].count += 1;
  }
  return buckets.map((b) => ({ ...b, amount: +b.amount.toFixed(2) }));
}

export function upcomingDeadlines(from = startOfToday(), count = 3) {
  const out = [];
  for (let m = 0; m < 3; m++) {
    for (const c of complianceCalendar) {
      const d = new Date(from.getFullYear(), from.getMonth() + m, c.dueDay);
      if (d >= from) out.push({ filing: c.filing, note: c.note, dueDate: iso(d), daysLeft: Math.round((d - from) / DAY) });
    }
  }
  return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, count);
}

export function gstSummary(month) {
  const ym = month || iso(startOfToday()).slice(0, 7);
  const inv = getInvoices().filter((i) => i.issueDate.startsWith(ym));
  const bills = getBills().filter((b) => b.billDate.startsWith(ym));
  const output = inv.reduce((s, i) => s + i.gstAmount, 0);
  const input = bills.reduce((s, b) => s + b.gstAmount, 0);
  return {
    month: ym, invoicesCount: inv.length, billsCount: bills.length,
    taxableSales: inv.reduce((s, i) => s + i.amount, 0),
    outputGst: +output.toFixed(2), inputTaxCredit: +input.toFixed(2),
    netGstPayable: +(output - input).toFixed(2),
    note: "Indicative figures from demo data. Always reconcile with the GST portal before filing.",
  };
}

export function clientSummary(name) {
  const key = Object.keys(clients).find((c) => c.toLowerCase().includes(String(name).toLowerCase()));
  if (!key) return null;
  const inv = getInvoices().filter((i) => i.client === key);
  const paid = inv.filter((i) => i.paidDate);
  const lateDays = paid.map((i) => Math.round((new Date(i.paidDate) - new Date(i.dueDate)) / DAY));
  const outstanding = inv.filter((i) => i.status !== "paid");
  const overdue = inv.filter((i) => i.status === "overdue");
  const avgDelay = lateDays.length ? Math.round(lateDays.reduce((a, b) => a + b, 0) / lateDays.length) : null;
  const risk = overdue.some((i) => i.daysOverdue > 45) ? "high" : overdue.length ? "medium" : "low";
  return {
    client: key, ...clients[key], invoices: inv.length,
    totalBilled: +inv.reduce((s, i) => s + i.total, 0).toFixed(2),
    outstanding: +outstanding.reduce((s, i) => s + i.total, 0).toFixed(2),
    overdueAmount: +overdue.reduce((s, i) => s + i.total, 0).toFixed(2),
    overdueInvoices: overdue.map((i) => i.id),
    avgDaysPastDueWhenPaid: avgDelay, risk,
  };
}

export function dashboard() {
  const inv = getInvoices();
  const open = inv.filter((i) => i.status !== "paid");
  const overdue = inv.filter((i) => i.status === "overdue");
  const sum = (a) => +a.reduce((s, i) => s + i.total, 0).toFixed(2);
  const month = iso(startOfToday()).slice(0, 7);
  const collectedThisMonth = +inv.filter((i) => i.paidDate && i.paidDate.startsWith(month)).reduce((s, i) => s + i.total, 0).toFixed(2);
  return {
    kpis: {
      outstanding: sum(open), overdue: sum(overdue), overdueCount: overdue.length, openCount: open.length,
      collectedThisMonth, gstPayable: gstSummary().netGstPayable,
    },
    aging: agingBuckets(inv),
    topOverdue: [...overdue].sort((a, b) => b.total - a.total).slice(0, 4),
    deadlines: upcomingDeadlines(),
    clients: Object.keys(clients),
  };
}

export { getInvoices, getBills, clients };
