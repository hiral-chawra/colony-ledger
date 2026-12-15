import { jsPDF } from "jspdf";

function pdfMoney(amount: number): string {
  return `Rs. ${amount.toLocaleString("en-IN")}`;
}

function safeFilename(title: string): string {
  return `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.pdf`;
}

function drawHeader(doc: jsPDF, colonyName: string, title: string, subtitle: string): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 0, pageWidth, 86, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(colonyName.toUpperCase(), 40, 30);

  doc.setFontSize(18);
  doc.text(title, 40, 54);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(subtitle, 40, 72);

  doc.setTextColor(15, 23, 42);
  return 114;
}

function drawFooter(doc: jsPDF, footerText: string) {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const generatedAt = new Date().toISOString().slice(0, 16).replace("T", " ");

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.line(40, pageHeight - 42, pageWidth - 40, pageHeight - 42);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`${footerText} • Generated ${generatedAt}`, 40, pageHeight - 26);
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - 40, pageHeight - 26, { align: "right" });
  }
}

export interface ReceiptPdfInput {
  colonyName: string;
  title: string;
  subtitle: string;
  rows: { label: string; value: string; bold?: boolean }[];
  footer?: string;
  fileName?: string;
}

export function downloadReceiptPdf(opts: ReceiptPdfInput) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = drawHeader(doc, opts.colonyName, opts.title, opts.subtitle);

  for (const row of opts.rows) {
    if (y > 760) {
      doc.addPage();
      y = 50;
    }

    doc.setDrawColor(226, 232, 240);
    doc.line(40, y + 10, pageWidth - 40, y + 10);

    doc.setFont("helvetica", row.bold ? "bold" : "normal");
    doc.setFontSize(10.5);
    doc.setTextColor(71, 85, 105);
    doc.text(row.label, 44, y);

    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(row.value, pageWidth - 44, y, { align: "right" });
    y += 28;
  }

  drawFooter(doc, opts.footer ?? `Official Receipt • ${opts.colonyName}`);
  doc.save(opts.fileName ?? safeFilename(`${opts.title}-${opts.subtitle}`));
}

export interface MonthlyStatementPdfInput {
  colonyName: string;
  monthLabel: string;
  billedTotal: number;
  collectedTotal: number;
  pendingTotal: number;
  collectionPct: number;
  countedIncome: number;
  approvedExpense: number;
  netBalance: number;
  invoices: {
    flatNo: string;
    residentName: string;
    amount: number;
    status: string;
    paidDate?: string;
    method?: string;
  }[];
  expenseCategories: { category: string; amount: number }[];
}

export function downloadMonthlyStatementPdf(input: MonthlyStatementPdfInput) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = drawHeader(
    doc,
    input.colonyName,
    `Monthly Account Statement — ${input.monthLabel}`,
    "Automated maintenance collection tally, expense summary & net surplus",
  );

  // Summary section
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text("1. Monthly Financial Summary", 40, y);
  y += 18;

  const summaryRows: [string, string][] = [
    ["Total Maintenance Billed", pdfMoney(input.billedTotal)],
    ["Maintenance Collected", `${pdfMoney(input.collectedTotal)} (${input.collectionPct}%)`],
    ["Pending / Overdue Dues", pdfMoney(input.pendingTotal)],
    ["Total Counted Income", pdfMoney(input.countedIncome)],
    ["Total Approved Expenses", pdfMoney(input.approvedExpense)],
    ["Net Monthly Surplus / Deficit", pdfMoney(input.netBalance)],
  ];

  for (const [label, val] of summaryRows) {
    doc.setDrawColor(226, 232, 240);
    doc.line(40, y + 8, pageWidth - 40, y + 8);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text(label, 44, y);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(val, pageWidth - 44, y, { align: "right" });
    y += 22;
  }

  // Flat-by-flat table
  y += 14;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(`2. Flat-by-Flat Collection Tally (${input.invoices.length} flats)`, 40, y);
  y += 18;

  if (input.invoices.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(`No invoices generated for ${input.monthLabel}.`, 44, y);
    y += 24;
  } else {
    doc.setFillColor(241, 245, 249);
    doc.rect(40, y - 12, pageWidth - 80, 20, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    doc.text("Flat", 46, y + 2);
    doc.text("Resident", 110, y + 2);
    doc.text("Status", 290, y + 2);
    doc.text("Paid Date / Method", 365, y + 2);
    doc.text("Amount", pageWidth - 46, y + 2, { align: "right" });
    y += 22;

    for (const inv of input.invoices) {
      if (y > 760) {
        doc.addPage();
        y = 50;
      }
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(inv.flatNo, 46, y);
      doc.text(inv.residentName.slice(0, 26), 110, y);
      doc.text(inv.status.toUpperCase(), 290, y);
      doc.text(inv.paidDate ? `${inv.paidDate} (${inv.method ?? "Online"})` : "—", 365, y);
      doc.text(pdfMoney(inv.amount), pageWidth - 46, y, { align: "right" });
      doc.setDrawColor(241, 245, 249);
      doc.line(40, y + 7, pageWidth - 40, y + 7);
      y += 20;
    }
  }

  // Expense category breakdown
  y += 14;
  if (y > 740) {
    doc.addPage();
    y = 50;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text("3. Expenses by Category", 40, y);
  y += 18;

  if (input.expenseCategories.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(`No expenses recorded in ${input.monthLabel}.`, 44, y);
  } else {
    for (const item of input.expenseCategories) {
      if (y > 760) {
        doc.addPage();
        y = 50;
      }
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105);
      doc.text(item.category.toUpperCase(), 44, y);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(15, 23, 42);
      doc.text(pdfMoney(item.amount), pageWidth - 44, y, { align: "right" });
      y += 20;
    }
  }

  drawFooter(doc, `Auto Monthly Accounts • ${input.colonyName}`);
  doc.save(safeFilename(`${input.colonyName}-monthly-statement-${input.monthLabel}`));
}

export function formatPdfCurrency(amount: number): string {
  return pdfMoney(amount);
}

export function downloadPaymentReceiptPdf(
  colonyName: string,
  payment: {
    flatNo: string;
    month: string;
    date: string;
    method: string;
    referenceNo: string;
    amount: number;
    razorpayOrderId?: string;
    razorpayPaymentId?: string;
  },
) {
  downloadReceiptPdf({
    colonyName,
    title: "Maintenance Payment Receipt",
    subtitle: `${payment.month} • Flat ${payment.flatNo}`,
    rows: [
      { label: "Flat Number", value: payment.flatNo },
      { label: "Billing Month", value: payment.month },
      { label: "Paid On", value: payment.date },
      { label: "Payment Method", value: payment.method },
      { label: "Reference Number", value: payment.referenceNo },
      ...(payment.razorpayOrderId ? [{ label: "Razorpay Order ID", value: payment.razorpayOrderId }] : []),
      ...(payment.razorpayPaymentId ? [{ label: "Razorpay Payment ID", value: payment.razorpayPaymentId }] : []),
      { label: "Amount Paid", value: pdfMoney(payment.amount), bold: true },
    ],
  });
}

export function downloadInvoiceReceiptPdf(
  colonyName: string,
  invoice: {
    id: number;
    residentName: string;
    flatNo: string;
    month: string;
    status: string;
    paidDate?: string;
    paymentMethod?: string;
    referenceNo?: string;
    razorpayOrderId?: string;
    razorpayPaymentId?: string;
    amount: number;
    breakdown: { item: string; amount: number }[];
  },
) {
  downloadReceiptPdf({
    colonyName,
    title: "Maintenance Receipt",
    subtitle: `Invoice #${invoice.id} • ${invoice.month}`,
    rows: [
      { label: "Resident", value: invoice.residentName },
      { label: "Flat Number", value: invoice.flatNo },
      { label: "Status", value: invoice.status.toUpperCase() },
      ...(invoice.paidDate ? [{ label: "Paid On", value: invoice.paidDate }] : []),
      ...(invoice.paymentMethod ? [{ label: "Payment Method", value: invoice.paymentMethod }] : []),
      ...(invoice.referenceNo ? [{ label: "Reference Number", value: invoice.referenceNo }] : []),
      ...(invoice.razorpayOrderId ? [{ label: "Razorpay Order ID", value: invoice.razorpayOrderId }] : []),
      ...(invoice.razorpayPaymentId ? [{ label: "Razorpay Payment ID", value: invoice.razorpayPaymentId }] : []),
      ...invoice.breakdown.map((b) => ({ label: b.item, value: pdfMoney(b.amount) })),
      { label: "Total Amount", value: pdfMoney(invoice.amount), bold: true },
    ],
  });
}
