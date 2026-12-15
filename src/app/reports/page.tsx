'use client';

import { useState, useMemo } from 'react';
import { useSelector } from 'react-redux';
import AppLayout from '@/components/AppLayout';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Pagination } from '../../components/ui/pagination';
import { RootState } from '../../store';
import { FileText, Download, Activity, Calendar, Target } from 'lucide-react';
import {
  useGetSalesReportQuery,
  useGetProductsQuery,
  useGetDuesQuery,
  useGetExpensesQuery,
  useGetShopsQuery,
  useGetSettingsQuery,
  useGetUsersQuery,
} from '../../store/apiSlice';
import { exportToCSV, formatDateBD, matchesSelectedShops } from '../../lib/utils';
import toast from 'react-hot-toast';

const getLocalDateString = (d: Date = new Date()): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const toLocalYMD = (raw: any): string => {
  if (!raw) return '';
  const d = new Date(raw);
  if (isNaN(d.getTime())) return '';
  return getLocalDateString(d);
};

export default function ReportsPage() {
  const todayStr = getLocalDateString();
  const firstOfMonth = `${todayStr.slice(0, 7)}-01`;

  const [startDate, setStartDate] = useState(firstOfMonth);
  const [endDate, setEndDate] = useState(todayStr);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;

  const { data: rawSales = [], isLoading: loadingSales } = useGetSalesReportQuery({});
  const { data: rawProducts = [] } = useGetProductsQuery({});
  const { data: rawDues = [] } = useGetDuesQuery({});
  const { data: rawExpenses = [] } = useGetExpensesQuery({});
  const { data: shops = [] } = useGetShopsQuery({});
  const { data: settings } = useGetSettingsQuery();
  const { data: users = [] } = useGetUsersQuery({});
  const selectedShops = useSelector((state: RootState) => state.pos.selectedShops);

  const sales = useMemo(
    () => rawSales.filter((s: any) => matchesSelectedShops(s.shopId, selectedShops, shops.length)),
    [rawSales, selectedShops, shops.length]
  );
  const products = useMemo(
    () => rawProducts.filter((p: any) => matchesSelectedShops(p.shopId, selectedShops, shops.length)),
    [rawProducts, selectedShops, shops.length]
  );
  const dues = useMemo(
    () => rawDues.filter((d: any) => matchesSelectedShops(d.shopId, selectedShops, shops.length)),
    [rawDues, selectedShops, shops.length]
  );
  const expenses = useMemo(
    () => rawExpenses.filter((e: any) => matchesSelectedShops(e.shopId, selectedShops, shops.length)),
    [rawExpenses, selectedShops, shops.length]
  );

  const filteredSales = useMemo(() => {
    if (!sales) return [];
    return sales.filter((s: any) => {
      const d = toLocalYMD(s.createdAt);
      if (startDate && d && d < startDate) return false;
      if (endDate && d && d > endDate) return false;
      return true;
    });
  }, [sales, startDate, endDate]);

  const filteredExpenses = useMemo(() => {
    if (!expenses) return [];
    return expenses.filter((e: any) => {
      const d = toLocalYMD(e.date || e.createdAt);
      if (startDate && d && d < startDate) return false;
      if (endDate && d && d > endDate) return false;
      return true;
    });
  }, [expenses, startDate, endDate]);

  const summary = useMemo(() => {
    let revenue = 0;
    let collected = 0;
    let due = 0;
    let returned = 0;
    let grossProfit = 0;

    filteredSales.forEach((s: any) => {
      const net = Number(s.netTotal || 0);
      if (s.status === 'RETURNED') {
        returned += net;
        return;
      }
      revenue += net;
      collected += Number(s.paid || 0);
      due += Number(s.due || 0);
      let saleProfit = 0;
      (s.items || []).forEach((item: any) => {
        const pPrice =
          Number(item.purchasePrice) ||
          Number(products?.find((p: any) => String(p.id) === String(item.productId))?.purchasePrice) ||
          0;
        const qty = Number(item.quantity) || 1;
        const itemTotal = Number(item.total) || Number(item.unitPrice || 0) * qty;
        saleProfit += itemTotal - pPrice * qty;
      });
      saleProfit -= Number(s.discount || 0);
      grossProfit += saleProfit;
    });

    const totalExp = filteredExpenses.reduce((sum: number, e: any) => sum + (Number(e.amount) || 0), 0);
    return {
      revenue,
      collected,
      due,
      returned,
      expenses: totalExp,
      netProfit: grossProfit - totalExp,
    };
  }, [filteredSales, filteredExpenses, products]);

  // Monthly Sales Target & Per-Staff Target Progress
  const currentMonthKey = todayStr.slice(0, 7);
  const currentYearNum = Number(todayStr.slice(0, 4));
  const currentMonthNum = Number(todayStr.slice(5, 7));

  const targetMetrics = useMemo(() => {
    const monthSales = sales.filter(
      (s: any) => s.status !== 'RETURNED' && toLocalYMD(s.createdAt).startsWith(currentMonthKey)
    );
    const monthRevenue = monthSales.reduce((sum: number, s: any) => sum + (Number(s.netTotal) || 0), 0);
    const settingsTarget = Number(settings?.monthlySalesTarget) || 0;

    const staffProgress = users.map((u: any) => {
      const target =
        Number(
          u.targets?.find((t: any) => Number(t.year) === currentYearNum && Number(t.month) === currentMonthNum)
            ?.amount
        ) || Number(u.salesTarget) || 0;
      const achieved = monthSales
        .filter((s: any) => String(s.sellerId) === String(u.id))
        .reduce((sum: number, s: any) => sum + (Number(s.netTotal) || 0), 0);
      const pct = target > 0 ? Math.min(100, Math.round((achieved / target) * 100)) : 0;
      return { id: u.id, name: u.name, target, achieved, pct };
    });

    const teamCombinedTarget = staffProgress.reduce((sum: number, s: any) => sum + s.target, 0);
    const effectiveTarget = settingsTarget > 0 ? settingsTarget : teamCombinedTarget;
    const overallPct = effectiveTarget > 0 ? Math.min(100, Math.round((monthRevenue / effectiveTarget) * 100)) : 0;
    return { monthRevenue, effectiveTarget, overallPct, staffProgress };
  }, [sales, settings?.monthlySalesTarget, users, currentMonthKey, currentYearNum, currentMonthNum]);

  const dateRangeLabel = startDate || endDate ? `${startDate || 'start'}_to_${endDate || 'today'}` : 'all_time';

  const handleExportSales = () => {
    if (filteredSales.length === 0) {
      toast.error('No sales data available for the selected date range.');
      return;
    }
    const formatted = filteredSales.map((s: any) => ({
      Invoice_No: s.invoiceNo || 'N/A',
      Date: formatDateBD(s.createdAt),
      Customer_Name: s.customer?.name || 'Walk-in Customer',
      Customer_Phone: s.customer?.phone || '',
      Payment_Method: s.paymentMethod || 'Cash',
      Total_Amount: Number(s.totalAmount || 0).toFixed(2),
      Discount: Number(s.discount || 0).toFixed(2),
      VAT: Number(s.vat || 0).toFixed(2),
      Net_Total: Number(s.netTotal || 0).toFixed(2),
      Paid: Number(s.paid || 0).toFixed(2),
      Due: Number(s.due || 0).toFixed(2),
      Status: s.status === 'RETURNED' ? 'RETURNED' : Number(s.due || 0) > 0 ? 'DUE' : s.status || 'COMPLETED',
    }));
    exportToCSV(formatted, `sales_report_${dateRangeLabel}`);
    toast.success('Sales report exported to CSV!');
  };

  const handleExportExpenses = () => {
    if (filteredExpenses.length === 0) {
      toast.error('No expenses available for the selected date range.');
      return;
    }
    const formatted = filteredExpenses.map((e: any) => ({
      Date: toLocalYMD(e.date || e.createdAt) || 'N/A',
      Title: e.title || '',
      Description: e.description || '',
      Amount: Number(e.amount || 0).toFixed(2),
    }));
    exportToCSV(formatted, `expenses_report_${dateRangeLabel}`);
    toast.success('Expenses report exported to CSV!');
  };

  const handleExportStock = () => {
    if (!products || products.length === 0) {
      toast.error('No product data available to export.');
      return;
    }
    const formatted = products.map((p: any) => ({
      Product_ID: p.id,
      Product_Name: p.name,
      Barcode: p.barcode || 'N/A',
      Category: p.category?.name || 'General',
      Current_Stock: p.stock ?? 0,
      Purchase_Price: Number(p.purchasePrice || 0).toFixed(2),
      Selling_Price: Number(p.sellingPrice || 0).toFixed(2),
      Stock_Value: (Number(p.stock || 0) * Number(p.purchasePrice || 0)).toFixed(2),
    }));
    exportToCSV(formatted, `stock_report_${todayStr}`);
    toast.success('Stock report exported to CSV!');
  };

  const handleExportDues = () => {
    if (!dues || dues.length === 0) {
      toast.error('No customer dues to export.');
      return;
    }
    const formatted = dues.map((d: any) => ({
      Invoice_No: d.invoiceNo || 'N/A',
      Date: formatDateBD(d.createdAt),
      Customer_Name: d.customer?.name || 'Walk-in Customer',
      Customer_Phone: d.customer?.phone || '',
      Net_Total: Number(d.netTotal || 0).toFixed(2),
      Paid: Number(d.paid || 0).toFixed(2),
      Due_Balance: Number(d.due || 0).toFixed(2),
    }));
    exportToCSV(formatted, `dues_report_${todayStr}`);
    toast.success('Dues report exported to CSV!');
  };

  const paginatedSales = filteredSales.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <AppLayout>
      <div className="flex-1 p-4 sm:p-8 overflow-y-auto">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Reports & Analytics</h1>

          {/* Date Range Filter Bar */}
          <div className="flex flex-wrap items-center gap-2 bg-card border border-border rounded-xl p-2.5 shadow-sm">
            <Calendar className="h-4 w-4 text-muted-foreground ml-1 hidden sm:block" />
            <Input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="w-36 h-8 text-xs"
            />
            <span className="text-xs text-muted-foreground font-medium">to</span>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="w-36 h-8 text-xs"
            />
            <div className="flex items-center gap-1 ml-1">
              <button
                type="button"
                onClick={() => {
                  setStartDate(todayStr);
                  setEndDate(todayStr);
                  setPage(1);
                }}
                className="px-2.5 py-1 text-xs font-medium rounded-md bg-muted hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  setStartDate(firstOfMonth);
                  setEndDate(todayStr);
                  setPage(1);
                }}
                className="px-2.5 py-1 text-xs font-medium rounded-md bg-muted hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
              >
                This Month
              </button>
              <button
                type="button"
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                  setPage(1);
                }}
                className="px-2.5 py-1 text-xs font-medium rounded-md bg-muted hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
              >
                All Time
              </button>
            </div>
          </div>
        </div>

        {/* Period Financial Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
          <div className="rounded-xl border border-border bg-card p-3.5 shadow-sm">
            <p className="text-[11px] font-semibold uppercase text-muted-foreground">Revenue</p>
            <p className="mt-1 text-lg font-bold text-foreground">৳ {summary.revenue.toFixed(2)}</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5 shadow-sm">
            <p className="text-[11px] font-semibold uppercase text-muted-foreground">Collected</p>
            <p className="mt-1 text-lg font-bold text-emerald-600">৳ {summary.collected.toFixed(2)}</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5 shadow-sm">
            <p className="text-[11px] font-semibold uppercase text-muted-foreground">Due</p>
            <p className="mt-1 text-lg font-bold text-amber-600">৳ {summary.due.toFixed(2)}</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5 shadow-sm">
            <p className="text-[11px] font-semibold uppercase text-muted-foreground">Expenses</p>
            <p className="mt-1 text-lg font-bold text-destructive">৳ {summary.expenses.toFixed(2)}</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5 shadow-sm">
            <p className="text-[11px] font-semibold uppercase text-muted-foreground">Returned</p>
            <p className="mt-1 text-lg font-bold text-rose-600">৳ {summary.returned.toFixed(2)}</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5 shadow-sm">
            <p className="text-[11px] font-semibold uppercase text-muted-foreground">Net Profit</p>
            <p
              className={`mt-1 text-lg font-bold ${
                summary.netProfit >= 0 ? 'text-success' : 'text-destructive'
              }`}
            >
              ৳ {summary.netProfit.toFixed(2)}
            </p>
          </div>
        </div>

        {/* Monthly Sales Target Progress Card */}
        <Card className="mb-6">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-base">
              <span className="inline-flex items-center gap-2">
                <Target className="h-5 w-5 text-primary" />
                Monthly Sales Target Progress ({currentMonthKey})
              </span>
              {targetMetrics.effectiveTarget > 0 && (
                <span className="text-sm font-extrabold text-primary">
                  {targetMetrics.overallPct}% Achieved
                </span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {targetMetrics.effectiveTarget > 0 ? (
              <div className="space-y-2">
                <div className="flex flex-wrap justify-between text-xs sm:text-sm">
                  <span>
                    Achieved: <strong className="text-emerald-700">৳ {targetMetrics.monthRevenue.toFixed(2)}</strong>
                  </span>
                  <span>
                    Target: <strong className="text-foreground">৳ {targetMetrics.effectiveTarget.toFixed(2)}</strong>
                  </span>
                  <span>
                    Remaining:{' '}
                    <strong className="text-amber-700">
                      ৳ {Math.max(0, targetMetrics.effectiveTarget - targetMetrics.monthRevenue).toFixed(2)}
                    </strong>
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      targetMetrics.overallPct >= 100 ? 'bg-emerald-500' : 'bg-primary'
                    }`}
                    style={{ width: `${targetMetrics.overallPct}%` }}
                  />
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                No Monthly Sales Target configured yet. Set it in Settings → General Settings or per staff member in Users Management.
              </p>
            )}

            {targetMetrics.staffProgress.some((sp: any) => sp.target > 0) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t">
                {targetMetrics.staffProgress
                  .filter((sp: any) => sp.target > 0)
                  .map((sp: any) => (
                    <div key={sp.id} className="rounded-lg border p-3 bg-muted/20 space-y-1.5 text-xs">
                      <div className="flex justify-between font-semibold">
                        <span className="truncate">{sp.name}</span>
                        <span className="text-primary">{sp.pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                        <div className="h-full bg-primary rounded-full" style={{ width: `${sp.pct}%` }} />
                      </div>
                      <div className="flex justify-between text-[11px] text-muted-foreground">
                        <span>৳ {sp.achieved.toFixed(0)}</span>
                        <span>Goal: ৳ {sp.target.toFixed(0)}</span>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="hover:border-primary transition-colors">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Sales Report</CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground mb-4">
                {filteredSales.length} invoices in selected date range.
              </p>
              <button
                onClick={handleExportSales}
                className="flex items-center gap-2 text-primary text-sm font-medium hover:underline cursor-pointer"
              >
                <Download size={16} /> Export CSV / Excel
              </button>
            </CardContent>
          </Card>

          <Card className="hover:border-primary transition-colors">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Expenses Report</CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground mb-4">
                {filteredExpenses.length} expense records in selected range.
              </p>
              <button
                onClick={handleExportExpenses}
                className="flex items-center gap-2 text-primary text-sm font-medium hover:underline cursor-pointer"
              >
                <Download size={16} /> Export CSV / Excel
              </button>
            </CardContent>
          </Card>

          <Card className="hover:border-primary transition-colors">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Stock Report</CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground mb-4">
                Current inventory levels, valuations, and stock counts.
              </p>
              <button
                onClick={handleExportStock}
                className="flex items-center gap-2 text-primary text-sm font-medium hover:underline cursor-pointer"
              >
                <Download size={16} /> Export CSV / Excel
              </button>
            </CardContent>
          </Card>

          <Card className="hover:border-primary transition-colors">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Due & Collections</CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground mb-4">
                Customer pending dues and collection summary.
              </p>
              <button
                onClick={handleExportDues}
                className="flex items-center gap-2 text-primary text-sm font-medium hover:underline cursor-pointer"
              >
                <Download size={16} /> Export CSV / Excel
              </button>
            </CardContent>
          </Card>
        </div>

        <Card className="mt-8">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity size={20} /> Filtered Sales Transactions ({filteredSales.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loadingSales ? (
              <p className="text-muted-foreground">Loading sales data...</p>
            ) : paginatedSales.length > 0 ? (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b">
                        <th className="py-2 pr-3">Date</th>
                        <th className="py-2 pr-3">Invoice</th>
                        <th className="py-2 pr-3">Customer</th>
                        <th className="py-2 pr-3">Payment</th>
                        <th className="py-2 pr-3">Net Total</th>
                        <th className="py-2 pr-3">Paid</th>
                        <th className="py-2 pr-3">Due</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedSales.map((sale: any) => (
                        <tr key={sale.id} className="border-b hover:bg-muted/50">
                          <td className="py-2 pr-3 whitespace-nowrap">
                            {formatDateBD(sale.createdAt)}
                          </td>
                          <td className="py-2 pr-3 font-medium whitespace-nowrap">{sale.invoiceNo || sale.id}</td>
                          <td className="py-2 pr-3">{sale.customer?.name || 'Walk-in Customer'}</td>
                          <td className="py-2 pr-3">{sale.paymentMethod || 'Cash'}</td>
                          <td className="py-2 pr-3 font-bold text-primary whitespace-nowrap">
                            ৳ {Number(sale.netTotal || 0).toFixed(2)}
                          </td>
                          <td className="py-2 pr-3 text-emerald-600 whitespace-nowrap">
                            ৳ {Number(sale.paid || 0).toFixed(2)}
                          </td>
                          <td className="py-2 pr-3 text-amber-600 whitespace-nowrap">
                            ৳ {Number(sale.due || 0).toFixed(2)}
                          </td>
                          <td className="py-2">
                            <span
                              className={`px-2 py-1 rounded-full text-xs font-bold ${
                                sale.status === 'RETURNED'
                                  ? 'bg-rose-100 text-rose-700'
                                  : Number(sale.due || 0) > 0
                                  ? 'bg-red-100 text-red-800'
                                  : sale.status === 'COMPLETED'
                                  ? 'bg-success/10 text-success'
                                  : 'bg-warning/10 text-warning'
                              }`}
                            >
                              {sale.status === 'RETURNED'
                                ? 'RETURNED'
                                : Number(sale.due || 0) > 0
                                ? 'DUE'
                                : sale.status || 'PAID'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  currentPage={page}
                  totalItems={filteredSales.length}
                  pageSize={PAGE_SIZE}
                  onPageChange={setPage}
                />
              </>
            ) : (
              <p className="text-muted-foreground">No sales found in this date range.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
