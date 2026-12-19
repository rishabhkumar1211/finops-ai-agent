// Curated, sourced notes on Indian GST and MSME payment rules, with keyword retrieval (no vector DB, no API keys).
// Each note carries its official source and the date it was last checked. Rules change by notification:
// re-check every note at least once a quarter and update `checked`. General information, not tax advice.

export const KNOWLEDGE_CHECKED = "2026-12-19";

export const NOTES = [
  {
    id: "monthly-return-dates",
    title: "GST return due dates for monthly filers",
    keywords: ["gstr-1", "gstr1", "gstr-3b", "gstr3b", "due date", "deadline", "monthly", "file", "filing", "return", "when", "5 crore"],
    text: "Monthly filers (aggregate turnover above Rs 5 crore, or those who did not opt for QRMP) file GSTR-1 by the 11th of the following month and GSTR-3B, with tax payment, by the 20th of the following month. Late GSTR-3B attracts a late fee and interest on tax paid late.",
    sources: ["https://www.indiafilings.com/gst/due-dates", "https://icmai.in/upload/Taxation/Courses/PPT/GST_18_PPT_0708_25_1.pdf"],
    checked: "2026-12-19",
  },
  {
    id: "qrmp-dates",
    title: "QRMP scheme: quarterly returns, monthly tax payment",
    keywords: ["qrmp", "quarterly", "quarter", "gstr-1", "gstr-3b", "iff", "invoice furnishing facility", "pmt-06", "pmt06", "due date", "deadline", "22nd", "24th", "13th", "25th", "small business"],
    text: "Taxpayers with aggregate turnover up to Rs 5 crore can opt for QRMP. They file GSTR-1 by the 13th of the month after the quarter and GSTR-3B by the 22nd or 24th of that month depending on the state (see the state note). Tax for the first two months of the quarter is still paid monthly through PMT-06 by the 25th of the following month. IFF is an optional upload of B2B invoices for the first two months of a quarter, due by the 13th of the next month; an IFF not filed by then expires, and those invoices go into the next IFF or the quarterly GSTR-1.",
    sources: ["https://tutorial.gst.gov.in/userguide/returns/FAQs_IFF.htm", "https://www.indiafilings.com/gst/due-dates"],
    checked: "2026-12-19",
  },
  {
    id: "qrmp-state-categories",
    title: "Which states file quarterly GSTR-3B on the 22nd and which on the 24th",
    keywords: ["22nd", "24th", "state", "category", "category x", "category y", "qrmp", "gstr-3b", "maharashtra", "karnataka", "gujarat", "tamil nadu", "kerala", "telangana", "delhi", "uttar pradesh", "west bengal", "punjab", "haryana", "rajasthan"],
    text: "Quarterly GSTR-3B is due on the 22nd of the month after the quarter for a principal place of business in Chhattisgarh, Madhya Pradesh, Gujarat, Maharashtra, Karnataka, Goa, Kerala, Tamil Nadu, Telangana, Andhra Pradesh, Daman and Diu, Dadra and Nagar Haveli, Puducherry, Andaman and Nicobar Islands or Lakshadweep. All other states and union territories (for example Delhi, Uttar Pradesh, Punjab, Haryana, Rajasthan, Bihar, West Bengal, Odisha, Assam and the North-East) file by the 24th.",
    sources: ["https://cleartax.in/s/quarterly-return-monthly-payment-qrmp-scheme-gst", "https://www.indiafilings.com/learn/new-gstr-3b-return-due-dates"],
    checked: "2026-12-19",
  },
  {
    id: "due-date-extensions",
    title: "Due dates can be extended by notification",
    keywords: ["extension", "extended", "notification", "due date", "deadline", "changed", "moved"],
    text: "The government extends GST due dates from time to time by notification, sometimes only for certain states or districts. For example, GSTR-3B for September 2025 was extended from 20 October to 25 October 2025, and the quarterly GSTR-3B for that quarter from 22/24 October to 25 October 2025. Always confirm the current date on the GST portal before relying on a computed one.",
    sources: ["https://cleartax.in/s/gst-calendar"],
    checked: "2026-12-19",
  },
  {
    id: "msme-delayed-payment",
    title: "Your rights as a micro or small supplier when a buyer pays late (MSMED Act)",
    keywords: ["msme", "msmed", "udyam", "micro", "small", "late payment", "delayed payment", "overdue", "interest", "45 days", "15 days", "samadhaan", "msefc", "recover", "legal", "section 15", "section 16", "collection", "chase", "client", "customer", "charge interest", "paying late", "pays late", "not paying", "not paid me", "owes me"],
    text: "Under Sections 15 and 16 of the MSMED Act, 2006, a buyer must pay a micro or small enterprise supplier within the agreed period, which cannot exceed 45 days from acceptance of the goods or services, or within 15 days if no period was agreed. After that the buyer owes compound interest with monthly rests at three times the bank rate notified by the RBI, whatever the contract says. The supplier can file the claim with the State's Micro and Small Enterprises Facilitation Council (MSEFC) through the MSME Samadhaan portal. The supplier must be registered on Udyam as micro or small (medium enterprises are not covered). Mentioning this calmly in a reminder is legitimate; actual claims are best handled with a CA or lawyer.",
    sources: ["https://www.dcmsme.gov.in/publications/LegalFramework.pdf", "https://en.vikaspedia.in/viewcontent/e-governance/online-citizen-services/government-to-business-services-g2b/msme-samadhaan"],
    checked: "2026-12-19",
  },
  {
    id: "buyer-tax-deduction-43bh",
    title: "Why buyers have a tax reason to pay micro and small suppliers on time (Section 43B(h))",
    keywords: ["43b", "43b(h)", "43bh", "income tax", "deduction", "disallowed", "msme", "micro", "small", "udyam", "45 days", "15 days", "buyer", "customer", "late payment", "collection", "chase", "tax benefit", "tax deduction", "deduct", "lose"],
    text: "Since 1 April 2024, Section 43B(h) of the Income-tax Act, 1961 lets a buyer deduct an amount owed to a micro or small enterprise in a financial year only if it is paid within the MSMED Act limit (15 days without a written agreement, up to 45 days with one); otherwise the deduction moves to the year of actual payment. It applies only to suppliers registered as micro or small, not medium. The Income-tax Act, 2025 replaced the 1961 Act from 1 April 2026, so confirm the current section reference with a CA before quoting it.",
    sources: ["https://cleartax.in/s/section-43bh-of-income-tax-act", "https://tallysolutions.com/accounting/section-43b-h-msme-payment-rules-compliance/"],
    checked: "2026-12-19",
  },
  {
    id: "itc-180-day-rule",
    title: "Input tax credit is reversed if you do not pay your supplier within 180 days (Rule 37)",
    keywords: ["itc", "input tax credit", "180 days", "rule 37", "reversal", "reverse", "unpaid supplier", "supplier", "vendor", "purchase", "bills", "payables", "section 16", "section 50"],
    text: "If you claim input tax credit on a bill but do not pay the supplier the value plus tax within 180 days of the invoice date, Section 16(2) and Rule 37 of the CGST Rules require you to pay back an amount equal to the credit, proportionate to the unpaid part, with interest under Section 50, in the GSTR-3B for the period right after the 180 days (reported in Table 4(B)(2)). The credit can be claimed again once you pay the supplier, but the interest is not refunded. Interest is commonly computed at 18% a year from the date the credit was claimed; confirm the computation with your CA.",
    sources: ["https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter5/rule37_v1.00.html", "https://taxguru.in/goods-and-service-tax/interest-delayed-payments-suppliers-180-days-gst-compliance.html"],
    checked: "2026-12-19",
  },
];

// States whose quarterly GSTR-3B is due on the 22nd (all others: 24th).
export const QRMP_22ND_STATES = ["chhattisgarh", "madhya pradesh", "gujarat", "maharashtra", "karnataka", "goa", "kerala", "tamil nadu", "telangana",
  "andhra pradesh", "daman and diu", "dadra and nagar haveli", "puducherry", "pondicherry", "andaman and nicobar islands", "lakshadweep"];

const STOP = new Set(["a", "an", "the", "is", "are", "do", "does", "i", "my", "we", "our", "to", "of", "for", "in", "on", "and", "or", "what", "when", "how", "can", "if", "it", "be", "me", "you", "your", "with", "by", "at", "this", "that", "should", "will", "much", "about", "from", "have", "has", "days", "day", "after", "within", "pay", "paid", "paying", "gst"]);
const words = (s) => String(s).toLowerCase().replace(/[^a-z0-9()\- ]+/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w));

// Keyword retrieval: phrase matches on keywords score highest, then single words in keywords, title and text.
export function searchNotes(question, limit = 3) {
  const q = String(question).toLowerCase(), qw = words(question);
  if (!qw.length) return [];
  const scored = NOTES.map((n) => {
    let score = 0;
    for (const k of n.keywords) if (q.includes(k)) score += k.includes(" ") || k.length > 6 ? 4 : 3;
    const title = words(n.title), text = words(n.text);
    for (const w of qw) { if (title.includes(w)) score += 2; if (text.includes(w)) score += 1; }
    return { n, score };
  }).filter((x) => x.score >= 3).sort((a, b) => b.score - a.score).slice(0, limit);
  return scored.map(({ n, score }) => ({ id: n.id, title: n.title, text: n.text, sources: n.sources, checked: n.checked, score }));
}
