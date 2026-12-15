// Single source of truth for all POS financial metrics (Revenue, Cash Flow, Dues,
// Expenses, Purchases, Returns, Gross Profit, and Net Profit).
// Shared by Dashboard, Reports, and Firestore stats so every screen agrees 100%.

export const getLocalDateString = (d: Date = new Date()): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const toLocalYMD = (inputDate: any): string => {
  if (!inputDate) return '';
  const d =
    typeof inputDate?.toDate === 'function'
      ? inputDate.toDate()
      : inputDate instanceof Date
      ? inputDate
      : new Date(inputDate);
  if (isNaN(d.getTime())) return '';
  return getLocalDateString(d);
};

export interface FinancialDayBucket {
  date: string;
  label: string;
  revenue: number;
  cashCollected: number;
  dueAmount: number;
  expenses: number;
  purchasePaid: number;
  cashBalance: number;
  grossProfit: number;
  netProfit: number;
  returnedAmount: number;
  salesCount: number;
}

export interface FinancialWindowSummary {
  totalRevenue: number;
  totalCashCollected: number;
  totalDueAmount: number;
  totalExpenses: number;
  totalPurchasePaid: number;
  totalSupplierDue: number;
  cashBalance: number;
  grossProfit: number;
  netProfit: number;
  returnedCount: number;
  returnedAmount: number;
  totalSales: number;
  dailyStats: FinancialDayBucket[];
}

export function aggregateFinancialWindow(
  sales: any[],
  expenses: any[],
  purchases: any[],
  productCostMap: Map<string, number>,
  startDate?: string,
  endDate?: string
): FinancialWindowSummary {
  let totalRevenue = 0;
  let totalCashCollected = 0;
  let totalDueAmount = 0;
  let grossProfit = 0;
  let totalExpenses = 0;
  let totalPurchasePaid = 0;
  let totalSupplierDue = 0;
  let returnedCount = 0;
  let returnedAmount = 0;
  let activeSalesCount = 0;

  const dayMap: Record<string, FinancialDayBucket> = {};
  const ensureDay = (dateStr: string) => {
    if (!dayMap[dateStr]) {
      dayMap[dateStr] = {
        date: dateStr,
        label: dateStr.slice(5), // MM-DD
        revenue: 0,
        cashCollected: 0,
        dueAmount: 0,
        expenses: 0,
        purchasePaid: 0,
        cashBalance: 0,
        grossProfit: 0,
        netProfit: 0,
        returnedAmount: 0,
        salesCount: 0,
      };
    }
    return dayMap[dateStr];
  };

  // M17: Unreadable/missing dates are strictly excluded when a date range filter is active
  const inRange = (dateStr: string): boolean => {
    if (startDate || endDate) {
      if (!dateStr) return false;
      if (startDate && dateStr < startDate) return false;
      if (endDate && dateStr > endDate) return false;
    }
    return true;
  };

  for (const sale of sales || []) {
    const sDate = toLocalYMD(sale.createdAt);
    const sNet = Number(sale.netTotal) || 0;

    if (sale.status === 'RETURNED') {
      // M17: Bucket returned sales by their actual return date (fallback to createdAt)
      const retDate = toLocalYMD(sale.returnedAt || sale.updatedAt || sale.createdAt);
      if (inRange(retDate)) {
        returnedCount += 1;
        returnedAmount += sNet;
        if (retDate) ensureDay(retDate).returnedAmount += sNet;
      }
      continue;
    }

    // H5: Ensure cash collected never exceeds netTotal even on legacy un-capped records
    const rawPaid = Number(sale.paid) || 0;
    const sPaid = sNet > 0 ? Math.min(rawPaid, sNet) : rawPaid;
    const sDue = Number(sale.due) || 0;
    const laterPayments = Array.isArray(sale.payments) ? sale.payments : [];
    const laterPaidSum = laterPayments.reduce(
      (sum: number, p: any) => sum + (Number(p.amount) || 0),
      0
    );
    const initialPaid = Math.max(0, sPaid - laterPaidSum);

    if (inRange(sDate)) {
      activeSalesCount += 1;
      // H8: Exclude pass-through VAT from net revenue / profit base
      const sVat = Number(sale.vat) || 0;
      const revenueExclVat = Math.max(0, sNet - sVat);
      totalRevenue += revenueExclVat;
      totalCashCollected += initialPaid;
      totalDueAmount += sDue;

      // H8: Prefer snapshotted item.purchasePrice (cost at sale time) over mutable catalog cost
      let saleProfit = 0;
      for (const item of sale.items || []) {
        const hasSnapshot =
          item.purchasePrice !== undefined &&
          item.purchasePrice !== null &&
          !isNaN(Number(item.purchasePrice));
        const pPrice = hasSnapshot
          ? Number(item.purchasePrice)
          : item.productId
          ? productCostMap.get(String(item.productId)) || 0
          : 0;
        const qty = Number(item.quantity) || 1;
        const itemTotal = Number(item.total) || Number(item.unitPrice || 0) * qty;
        saleProfit += itemTotal - pPrice * qty;
      }
      saleProfit -= Number(sale.discount) || 0;
      saleProfit -= Number(sale.loyaltyDiscount) || 0;
      grossProfit += saleProfit;

      if (sDate) {
        const dayRow = ensureDay(sDate);
        dayRow.revenue += revenueExclVat;
        dayRow.cashCollected += initialPaid;
        dayRow.dueAmount += sDue;
        dayRow.grossProfit += saleProfit;
        dayRow.salesCount += 1;
      }
    }

    // Attribute subsequent due payments to their exact collection date
    for (const p of laterPayments) {
      const pAmt = Number(p.amount) || 0;
      if (pAmt <= 0) continue;
      const pDate = toLocalYMD(p.date || p.createdAt || sale.createdAt);
      if (inRange(pDate)) {
        totalCashCollected += pAmt;
        if (pDate) ensureDay(pDate).cashCollected += pAmt;
      }
    }
  }

  for (const exp of expenses || []) {
    const eDate = toLocalYMD(exp.date || exp.createdAt);
    if (!inRange(eDate)) continue;
    const amt = Number(exp.amount) || 0;
    totalExpenses += amt;
    if (eDate) {
      ensureDay(eDate).expenses += amt;
    }
  }

  for (const pur of purchases || []) {
    const purDate = toLocalYMD(pur.date || pur.createdAt);
    const pPaid = Number(pur.paid) || 0;
    const pDue = Number(pur.due) || 0;
    const purPayments = Array.isArray(pur.payments) ? pur.payments : [];
    const laterPurSum = purPayments.reduce((sum: number, p: any) => sum + (Number(p.amount) || 0), 0);
    const initialPurPaid = Math.max(0, pPaid - laterPurSum);

    if (inRange(purDate)) {
      totalSupplierDue += pDue;
      if (initialPurPaid > 0) {
        totalPurchasePaid += initialPurPaid;
        if (purDate) ensureDay(purDate).purchasePaid += initialPurPaid;
      }
    }

    for (const pp of purPayments) {
      const amt = Number(pp.amount) || 0;
      if (amt <= 0) continue;
      const ppDate = toLocalYMD(pp.date || pp.createdAt || pur.createdAt);
      if (inRange(ppDate)) {
        totalPurchasePaid += amt;
        if (ppDate) ensureDay(ppDate).purchasePaid += amt;
      }
    }
  }

  const dailyStats = Object.values(dayMap)
    .map((row) => ({
      ...row,
      cashBalance: row.cashCollected - row.expenses - row.purchasePaid,
      netProfit: row.grossProfit - row.expenses,
    }))
    .sort((a, b) => b.date.localeCompare(a.date));

  return {
    totalRevenue,
    totalCashCollected,
    totalDueAmount,
    totalExpenses,
    totalPurchasePaid,
    totalSupplierDue,
    cashBalance: totalCashCollected - totalExpenses - totalPurchasePaid,
    grossProfit,
    netProfit: grossProfit - totalExpenses,
    returnedCount,
    returnedAmount,
    totalSales: activeSalesCount,
    dailyStats,
  };
}
