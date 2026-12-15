'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import AppLayout from '@/components/AppLayout';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { RootState } from '../../store';
import { formatDateBD, matchesSelectedShops } from '../../lib/utils';
import {
  TrendingUp,
  Wallet,
  RotateCcw,
  Receipt,
  Banknote,
  Landmark,
  AlertTriangle,
  Calendar,
  ShoppingCart,
  Plus,
  ArrowUpRight,
  Package,
  BarChart3,
  Clock,
  Target,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  useGetSalesQuery,
  useGetProductsQuery,
  useGetCustomersQuery,
  useGetExpensesQuery,
  useGetPurchasesQuery,
  useGetShopsQuery,
  useGetSettingsQuery,
  useGetUsersQuery,
  useGetCompanyQuery,
} from '../../store/apiSlice';

const getLocalDateString = (d: Date = new Date()): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const toLocalYMD = (inputDate: any): string => {
  if (!inputDate) return '';
  const d = new Date(inputDate);
  if (isNaN(d.getTime())) return '';
  return getLocalDateString(d);
};

const formatMoney = (val: any) =>
  Number(val || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatCompact = (val: number) => {
  if (Math.abs(val) >= 1000000) return `${(val / 1000000).toFixed(1)}M`;
  if (Math.abs(val) >= 1000) return `${(val / 1000).toFixed(1)}k`;
  return val.toFixed(0);
};

interface DayBucket {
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

function aggregateWindow(
  sales: any[],
  expenses: any[],
  purchases: any[],
  productCostMap: Map<string, number>,
  startDate?: string,
  endDate?: string
) {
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

  const dayMap: Record<string, DayBucket> = {};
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

  const inRange = (dateStr: string) => {
    if (startDate && (!dateStr || dateStr < startDate)) return false;
    if (endDate && (!dateStr || dateStr > endDate)) return false;
    return true;
  };

  for (const sale of sales) {
    const sDate = toLocalYMD(sale.createdAt);
    const sNet = Number(sale.netTotal) || 0;

    if (sale.status === 'RETURNED') {
      if (inRange(sDate)) {
        returnedCount += 1;
        returnedAmount += sNet;
        ensureDay(sDate || 'Unknown').returnedAmount += sNet;
      }
      continue;
    }

    const sPaid = Number(sale.paid) || 0;
    const sDue = Number(sale.due) || 0;
    const laterPayments = Array.isArray(sale.payments) ? sale.payments : [];
    const laterPaidSum = laterPayments.reduce(
      (sum: number, p: any) => sum + (Number(p.amount) || 0),
      0
    );
    const initialPaid = Math.max(0, sPaid - laterPaidSum);

    if (inRange(sDate)) {
      activeSalesCount += 1;
      totalRevenue += sNet;
      totalCashCollected += initialPaid;
      totalDueAmount += sDue;

      let saleProfit = 0;
      for (const item of sale.items || []) {
        const pPrice =
          Number(item.purchasePrice) ||
          (item.productId ? productCostMap.get(String(item.productId)) || 0 : 0);
        const qty = Number(item.quantity) || 1;
        const itemTotal = Number(item.total) || Number(item.unitPrice || 0) * qty;
        saleProfit += itemTotal - pPrice * qty;
      }
      saleProfit -= Number(sale.discount) || 0;
      saleProfit -= Number(sale.loyaltyDiscount) || 0;
      grossProfit += saleProfit;

      const dayRow = ensureDay(sDate || 'Unknown');
      dayRow.revenue += sNet;
      dayRow.cashCollected += initialPaid;
      dayRow.dueAmount += sDue;
      dayRow.grossProfit += saleProfit;
      dayRow.salesCount += 1;
    }

    for (const p of laterPayments) {
      const pAmt = Number(p.amount) || 0;
      if (pAmt <= 0) continue;
      const pDate = toLocalYMD(p.date || p.createdAt || sale.createdAt);
      if (inRange(pDate)) {
        totalCashCollected += pAmt;
        ensureDay(pDate || 'Unknown').cashCollected += pAmt;
      }
    }
  }

  for (const exp of expenses) {
    const eDate = toLocalYMD(exp.date || exp.createdAt);
    if (!inRange(eDate)) continue;

    const amt = Number(exp.amount) || 0;
    totalExpenses += amt;
    if (eDate) {
      ensureDay(eDate).expenses += amt;
    }
  }

  // Track supplier purchase payments (cash out) & supplier payables accurately by payment date
  for (const pur of purchases) {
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

  const dailyList = Object.values(dayMap)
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
    dailyStats: dailyList,
  };
}

export default function Dashboard() {
  const todayStr = getLocalDateString();
  const currentMonthStr = todayStr.substring(0, 7);

  const [heroPeriod, setHeroPeriod] = useState<'today' | 'month' | 'all'>('month');
  const [breakdownTab, setBreakdownTab] = useState<'daily' | 'monthly'>('monthly');
  const [dailyDate, setDailyDate] = useState(todayStr);
  const [monthlyMonth, setMonthlyMonth] = useState(currentMonthStr);

  // Single-pass cached queries (shared across POS, Inventory, Customers, Expenses, Purchases!)
  const { data: rawSales = [], isLoading: loadingSales } = useGetSalesQuery({});
  const { data: rawProducts = [], isLoading: loadingProducts } = useGetProductsQuery({});
  const { data: customers = [] } = useGetCustomersQuery({});
  const { data: rawExpenses = [], isLoading: loadingExpenses } = useGetExpensesQuery({});
  const { data: rawPurchases = [] } = useGetPurchasesQuery({});
  const { data: shops = [] } = useGetShopsQuery({});
  const { data: settings } = useGetSettingsQuery();
  const { data: users = [] } = useGetUsersQuery({});
  const { data: company } = useGetCompanyQuery({});
  const selectedShops = useSelector((state: RootState) => state.pos.selectedShops);

  // Instant 0ms Multi-Shop Filtering (reacts immediately when Sidebar shop filter changes)
  const sales = useMemo(
    () => rawSales.filter((s: any) => matchesSelectedShops(s.shopId, selectedShops, shops.length)),
    [rawSales, selectedShops, shops.length]
  );
  const products = useMemo(
    () => rawProducts.filter((p: any) => matchesSelectedShops(p.shopId, selectedShops, shops.length)),
    [rawProducts, selectedShops, shops.length]
  );
  const expenses = useMemo(
    () => rawExpenses.filter((e: any) => matchesSelectedShops(e.shopId, selectedShops, shops.length)),
    [rawExpenses, selectedShops, shops.length]
  );
  const purchases = useMemo(
    () => rawPurchases.filter((p: any) => matchesSelectedShops(p.shopId, selectedShops, shops.length)),
    [rawPurchases, selectedShops, shops.length]
  );

  const isInitialLoading =
    (loadingSales && rawSales.length === 0) ||
    (loadingProducts && rawProducts.length === 0) ||
    (loadingExpenses && rawExpenses.length === 0);

  const productCostMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of rawProducts) {
      map.set(String(p.id), Number(p.purchasePrice) || 0);
    }
    return map;
  }, [rawProducts]);

  const monthlyRange = useMemo(() => {
    if (!monthlyMonth) return { startDate: '', endDate: '' };
    const [year, month] = monthlyMonth.split('-');
    const y = Number(year);
    const m = Number(month);
    const firstDay = `${year}-${String(m).padStart(2, '0')}-01`;
    const lastDayNum = new Date(y, m, 0).getDate();
    const lastDay = `${year}-${String(m).padStart(2, '0')}-${String(lastDayNum).padStart(2, '0')}`;
    return { startDate: firstDay, endDate: lastDay };
  }, [monthlyMonth]);

  const currentMonthRange = useMemo(() => {
    const [year, month] = currentMonthStr.split('-');
    const y = Number(year);
    const m = Number(month);
    const lastDayNum = new Date(y, m, 0).getDate();
    return {
      startDate: `${year}-${String(m).padStart(2, '0')}-01`,
      endDate: `${year}-${String(m).padStart(2, '0')}-${String(lastDayNum).padStart(2, '0')}`,
    };
  }, [currentMonthStr]);

  // All-time running cash balance (Total Sales & Due Cash In - Total Expenses - Total Purchase Payments)
  const allTimeStats = useMemo(
    () => aggregateWindow(sales, expenses, purchases, productCostMap),
    [sales, expenses, purchases, productCostMap]
  );

  // Instant 0ms client-side aggregations from cached collections
  const thisMonthStats = useMemo(
    () =>
      aggregateWindow(
        sales,
        expenses,
        purchases,
        productCostMap,
        currentMonthRange.startDate,
        currentMonthRange.endDate
      ),
    [sales, expenses, purchases, productCostMap, currentMonthRange]
  );

  const heroStats = useMemo(() => {
    if (heroPeriod === 'today') {
      return aggregateWindow(sales, expenses, purchases, productCostMap, todayStr, todayStr);
    }
    if (heroPeriod === 'month') {
      return thisMonthStats;
    }
    return allTimeStats;
  }, [sales, expenses, purchases, productCostMap, heroPeriod, todayStr, thisMonthStats, allTimeStats]);

  const dailyStats = useMemo(
    () => aggregateWindow(sales, expenses, purchases, productCostMap, dailyDate, dailyDate),
    [sales, expenses, purchases, productCostMap, dailyDate]
  );

  const monthlyStats = useMemo(
    () =>
      aggregateWindow(
        sales,
        expenses,
        purchases,
        productCostMap,
        monthlyRange.startDate,
        monthlyRange.endDate
      ),
    [sales, expenses, purchases, productCostMap, monthlyRange]
  );

  // Monthly Sales Target Progress (from General Settings or combined Staff Monthly Targets)
  const currentYearNum = new Date().getFullYear();
  const currentMonthNum = new Date().getMonth() + 1;
  const monthlySalesTarget = useMemo(() => {
    const settingsTarget = Number(settings?.monthlySalesTarget) || 0;
    if (settingsTarget > 0) return settingsTarget;
    return users.reduce((sum: number, u: any) => {
      const mTarget =
        Number(
          u.targets?.find((t: any) => Number(t.year) === currentYearNum && Number(t.month) === currentMonthNum)
            ?.amount
        ) || Number(u.salesTarget) || 0;
      return sum + mTarget;
    }, 0);
  }, [settings?.monthlySalesTarget, users, currentYearNum, currentMonthNum]);

  const targetProgressPct =
    monthlySalesTarget > 0
      ? Math.min(100, Math.round((thisMonthStats.totalRevenue / monthlySalesTarget) * 100))
      : 0;

  const chartSeries = useMemo(() => {
    return [...monthlyStats.dailyStats].reverse();
  }, [monthlyStats.dailyStats]);

  const lowStockItems = useMemo(() => {
    return products
      .filter((p: any) => Number(p.stock) < 5)
      .sort((a: any, b: any) => Number(a.stock) - Number(b.stock))
      .slice(0, 8);
  }, [products]);

  const totalInventoryValue = useMemo(() => {
    return products.reduce(
      (sum: number, p: any) => sum + (Number(p.stock) || 0) * (Number(p.purchasePrice) || 0),
      0
    );
  }, [products]);

  const recentSales = useMemo(() => sales.slice(0, 6), [sales]);

  const collectionRatio =
    heroStats.totalRevenue > 0
      ? Math.min(100, Math.round((heroStats.totalCashCollected / heroStats.totalRevenue) * 100))
      : 0;
  const profitMargin =
    heroStats.totalRevenue > 0
      ? ((heroStats.netProfit / heroStats.totalRevenue) * 100).toFixed(1)
      : '0.0';

  const todayDisplay = new Date().toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const activeRows = breakdownTab === 'daily' ? dailyStats.dailyStats : monthlyStats.dailyStats;

  return (
    <AppLayout>
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Executive Hero Banner */}
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#3E2723] via-[#4E342E] to-[#2C1A16] p-5 sm:p-7 text-white shadow-lg">
          <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-amber-300/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full bg-emerald-400/10 blur-3xl" />

          <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-amber-100 backdrop-blur-sm">
                <Clock className="h-3.5 w-3.5" />
                <span>{todayDisplay}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                {company?.name || 'Showroom'} Command Center
              </h1>
              <p className="text-xs sm:text-sm text-white/75 max-w-xl">
                Real-time overview of sales, cash collections, expenses, net profit, and inventory health.
              </p>
            </div>

            {/* Quick Action Pills (Fitts's Law) */}
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/pos"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs sm:text-sm font-bold text-[#3E2723] shadow-md hover:bg-amber-50 transition-all active:scale-[0.98]"
              >
                <ShoppingCart className="h-4 w-4" />
                New POS Sale
              </Link>
              <Link
                href="/inventory/new"
                className="inline-flex items-center gap-2 rounded-xl bg-white/15 border border-white/20 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-white/25 transition-all"
              >
                <Plus className="h-4 w-4" />
                Add Product
              </Link>
              <Link
                href="/dues"
                className="inline-flex items-center gap-2 rounded-xl bg-white/15 border border-white/20 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-white/25 transition-all"
              >
                <Wallet className="h-4 w-4" />
                Dues
              </Link>
              <Link
                href="/expenses"
                className="inline-flex items-center gap-2 rounded-xl bg-white/15 border border-white/20 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-white/25 transition-all"
              >
                <Receipt className="h-4 w-4" />
                Expense
              </Link>
            </div>
          </div>

          {/* Period Switcher Strip */}
          <div className="relative mt-6 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl bg-black/25 p-1 backdrop-blur-sm">
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: 'month', label: 'This Month' },
                  { id: 'all', label: 'All Time' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setHeroPeriod(tab.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    heroPeriod === tab.id
                      ? 'bg-white text-[#3E2723] shadow-sm'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-white/80">
              <span>
                Active Invoices: <strong className="text-white">{heroStats.totalSales}</strong>
              </span>
              <span>
                Customers: <strong className="text-white">{customers.length}</strong>
              </span>
              <span>
                Stock Value: <strong className="text-amber-200">৳ {formatMoney(totalInventoryValue)}</strong>
              </span>
            </div>
          </div>
        </section>

        {/* Bento KPI Grid (With Shimmer Skeletons during initial load) */}
        {isInitialLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4">
            {['lg:col-span-6', 'lg:col-span-6', 'lg:col-span-4', 'lg:col-span-4', 'lg:col-span-4'].map((spanClass, idx) => (
              <div
                key={idx}
                className={`${spanClass} h-36 rounded-2xl border border-border bg-card p-5 animate-pulse space-y-3`}
              >
                <div className="h-3.5 w-28 rounded bg-muted" />
                <div className="h-8 w-40 rounded bg-muted" />
                <div className="h-2.5 w-full rounded bg-muted" />
              </div>
            ))}
          </div>
        ) : (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4">
            {/* Spotlight Current Cash in Hand (Total Balance = Cash In - Expenses) */}
            <div className="lg:col-span-6 rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50/90 via-white to-white p-5 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                    <Landmark className="h-3.5 w-3.5" />
                    Cash in Hand (Total Balance)
                  </p>
                  <p
                    className={`mt-2 text-3xl font-extrabold tracking-tight tabular-nums ${
                      allTimeStats.cashBalance >= 0 ? 'text-[#3E2723]' : 'text-destructive'
                    }`}
                  >
                    ৳ {formatMoney(allTimeStats.cashBalance)}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                    heroStats.cashBalance >= 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {heroPeriod === 'today' ? 'Today' : heroPeriod === 'month' ? 'Month' : 'Net'}:{' '}
                  {heroStats.cashBalance >= 0 ? '+' : ''}৳ {formatCompact(heroStats.cashBalance)}
                </span>
              </div>
              <div className="mt-4 pt-3 border-t border-amber-100 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  Cash In:{' '}
                  <strong className="text-emerald-700">
                    +৳ {formatMoney(allTimeStats.totalCashCollected)}
                  </strong>
                </span>
                <span>
                  Expenses:{' '}
                  <strong className="text-destructive">
                    -৳ {formatMoney(allTimeStats.totalExpenses)}
                  </strong>
                </span>
                <span>
                  Purchases:{' '}
                  <strong className="text-rose-700">
                    -৳ {formatMoney(allTimeStats.totalPurchasePaid)}
                  </strong>
                </span>
                {allTimeStats.totalSupplierDue > 0 && (
                  <span>
                    Supplier Due:{' '}
                    <strong className="text-amber-700">
                      ৳ {formatMoney(allTimeStats.totalSupplierDue)}
                    </strong>
                  </span>
                )}
              </div>
            </div>

            {/* Spotlight Net Profit Card */}
            <div className="lg:col-span-6 rounded-2xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50/80 via-white to-white p-5 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                    Net Profit ({heroPeriod === 'today' ? 'Today' : heroPeriod === 'month' ? 'This Month' : 'All Time'})
                  </p>
                  <p
                    className={`mt-2 text-3xl font-extrabold tracking-tight tabular-nums ${
                      heroStats.netProfit >= 0 ? 'text-emerald-700' : 'text-destructive'
                    }`}
                  >
                    ৳ {formatMoney(heroStats.netProfit)}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                  <TrendingUp className="h-3.5 w-3.5" />
                  {profitMargin}%
                </span>
              </div>
              <div className="mt-4 pt-3 border-t border-emerald-100 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  Gross Profit: <strong className="text-foreground">৳ {formatMoney(heroStats.grossProfit)}</strong>
                </span>
                <span>
                  Period Expenses: <strong className="text-destructive">-৳ {formatMoney(heroStats.totalExpenses)}</strong>
                </span>
              </div>
            </div>

            {/* Revenue & Collection Card */}
            <div className="lg:col-span-4 rounded-2xl border border-border bg-card p-5 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Sales Revenue
                  </p>
                  <p className="mt-2 text-2xl font-bold text-foreground tabular-nums">
                    ৳ {formatMoney(heroStats.totalRevenue)}
                  </p>
                </div>
                <div className="rounded-xl bg-primary/10 p-2.5 text-primary">
                  <Banknote className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-4 space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-emerald-700 font-medium">
                    Cash In: ৳ {formatMoney(heroStats.totalCashCollected)}
                  </span>
                  <span className="font-semibold text-muted-foreground">{collectionRatio}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                    style={{ width: `${collectionRatio}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Pending Dues Card */}
            <div className="lg:col-span-4 rounded-2xl border border-border bg-card p-5 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Pending Due
                  </p>
                  <p className="mt-2 text-2xl font-bold text-amber-600 tabular-nums">
                    ৳ {formatMoney(heroStats.totalDueAmount)}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-100 p-2.5 text-amber-700">
                  <Wallet className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs">
                <span className="text-muted-foreground">
                  Total Unpaid: <strong className="text-amber-700">৳ {formatMoney(allTimeStats.totalDueAmount)}</strong>
                </span>
                <Link
                  href="/dues"
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                >
                  Collect <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            {/* Expenses & Returns Card */}
            <div className="lg:col-span-4 rounded-2xl border border-border bg-card p-5 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Expenses
                  </p>
                  <p className="mt-2 text-2xl font-bold text-destructive tabular-nums">
                    ৳ {formatMoney(heroStats.totalExpenses)}
                  </p>
                </div>
                <div className="rounded-xl bg-destructive/10 p-2.5 text-destructive">
                  <Receipt className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1 text-rose-600 font-medium">
                  <RotateCcw className="h-3.5 w-3.5" />
                  Returns ({heroStats.returnedCount}): ৳ {formatMoney(heroStats.returnedAmount)}
                </span>
                <Link
                  href="/expenses"
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                >
                  Manage <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </section>
        )}

        {/* Monthly Sales Target Tracker */}
        <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-primary/10 p-2.5 text-primary shrink-0">
                <Target className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-foreground">
                  Monthly Sales Target ({currentMonthStr})
                </h2>
                <p className="text-xs text-muted-foreground">
                  {monthlySalesTarget > 0
                    ? `Achieved ৳ ${formatMoney(thisMonthStats.totalRevenue)} of ৳ ${formatMoney(monthlySalesTarget)} target`
                    : 'Set a Monthly Sales Target in Settings to track showroom achievement.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {monthlySalesTarget > 0 ? (
                <div className="text-right">
                  <span className="text-lg font-extrabold text-primary tabular-nums">{targetProgressPct}%</span>
                  <p className="text-[11px] text-muted-foreground">
                    Remaining: ৳ {formatMoney(Math.max(0, monthlySalesTarget - thisMonthStats.totalRevenue))}
                  </p>
                </div>
              ) : (
                <Link
                  href="/settings"
                  className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90"
                >
                  Set Target
                </Link>
              )}
            </div>
          </div>
          {monthlySalesTarget > 0 && (
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  targetProgressPct >= 100 ? 'bg-emerald-500' : 'bg-primary'
                }`}
                style={{ width: `${targetProgressPct}%` }}
              />
            </div>
          )}
        </section>

        {/* Main Content Grid: Chart + Breakdown (Left 2/3) & Live Feeds (Right 1/3) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Columns */}
          <div className="lg:col-span-2 space-y-6">
            {/* Revenue vs Net Profit Chart */}
            <Card className="rounded-2xl border-border shadow-sm">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2">
                <div>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-primary" />
                    Revenue &amp; Net Profit Trend
                  </CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Daily financial curve for {monthlyMonth}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <Input
                    type="month"
                    value={monthlyMonth}
                    onChange={(e) => setMonthlyMonth(e.target.value)}
                    className="w-40 h-9 text-xs"
                  />
                </div>
              </CardHeader>
              <CardContent className="pt-2">
                {isInitialLoading ? (
                  <div className="h-64 rounded-xl bg-muted/60 animate-pulse" />
                ) : chartSeries.length === 0 ? (
                  <div className="h-60 rounded-xl border border-dashed border-border flex flex-col items-center justify-center text-center p-6 text-muted-foreground">
                    <BarChart3 className="h-8 w-8 mb-2 opacity-40" />
                    <p className="text-sm font-medium">No transactions recorded for {monthlyMonth}</p>
                    <p className="text-xs mt-1">Create a sale in POS to see your live chart here.</p>
                  </div>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartSeries} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                        <defs>
                          <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#4E342E" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="#4E342E" stopOpacity={0.0} />
                          </linearGradient>
                          <linearGradient id="profitGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10B981" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: '#6B7280' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tickFormatter={formatCompact}
                          tick={{ fontSize: 11, fill: '#6B7280' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          formatter={(value: any, name: any) => [
                            `৳ ${formatMoney(value)}`,
                            name === 'revenue' ? 'Revenue' : 'Net Profit',
                          ]}
                          contentStyle={{
                            borderRadius: '12px',
                            border: '1px solid #E5E7EB',
                            boxShadow: '0 10px 25px -5px rgba(0,0,0,0.08)',
                            fontSize: '12px',
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="revenue"
                          stroke="#4E342E"
                          strokeWidth={2.5}
                          fill="url(#revGrad)"
                        />
                        <Area
                          type="monotone"
                          dataKey="netProfit"
                          stroke="#10B981"
                          strokeWidth={2.5}
                          fill="url(#profitGrad)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Unified Daily / Monthly Financial Ledger */}
            <Card className="rounded-2xl border-border shadow-sm">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
                <div className="inline-flex rounded-xl bg-muted p-1 self-start">
                  <button
                    type="button"
                    onClick={() => setBreakdownTab('daily')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      breakdownTab === 'daily'
                        ? 'bg-card text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Daily Ledger
                  </button>
                  <button
                    type="button"
                    onClick={() => setBreakdownTab('monthly')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      breakdownTab === 'monthly'
                        ? 'bg-card text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Monthly Ledger
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  {breakdownTab === 'daily' ? (
                    <Input
                      type="date"
                      value={dailyDate}
                      onChange={(e) => setDailyDate(e.target.value)}
                      className="w-40 h-9 text-xs"
                    />
                  ) : (
                    <Input
                      type="month"
                      value={monthlyMonth}
                      onChange={(e) => setMonthlyMonth(e.target.value)}
                      className="w-40 h-9 text-xs"
                    />
                  )}
                </div>
              </CardHeader>

              <CardContent className="pt-4">
                {activeRows.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-6 text-center">
                    No sales or expenses recorded for the selected period.
                  </p>
                ) : (
                  <div className="overflow-x-auto max-h-[340px]">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm tabular-nums">
                      <thead>
                        <tr className="border-b text-muted-foreground">
                          <th className="py-2.5 pr-3 font-semibold">Date</th>
                          <th className="py-2.5 pr-3 font-semibold">Sales</th>
                          <th className="py-2.5 pr-3 font-semibold">Revenue</th>
                          <th className="py-2.5 pr-3 font-semibold text-emerald-700">Cash In</th>
                          <th className="py-2.5 pr-3 font-semibold text-amber-700">Due</th>
                          <th className="py-2.5 pr-3 font-semibold text-destructive">Expenses</th>
                          <th className="py-2.5 pr-3 font-semibold text-rose-700">Purchases</th>
                          <th className="py-2.5 pr-3 font-semibold text-[#3E2723]">Cash Balance</th>
                          <th className="py-2.5 font-semibold text-emerald-700 text-right">Net Profit</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeRows.map((day) => (
                          <tr key={day.date} className="border-b last:border-0 hover:bg-muted/40">
                            <td className="py-2.5 pr-3 font-medium whitespace-nowrap">{formatDateBD(day.date)}</td>
                            <td className="py-2.5 pr-3">{day.salesCount}</td>
                            <td className="py-2.5 pr-3 whitespace-nowrap">৳ {formatMoney(day.revenue)}</td>
                            <td className="py-2.5 pr-3 text-emerald-700 whitespace-nowrap">
                              ৳ {formatMoney(day.cashCollected)}
                            </td>
                            <td className="py-2.5 pr-3 text-amber-700 whitespace-nowrap">
                              ৳ {formatMoney(day.dueAmount)}
                            </td>
                            <td className="py-2.5 pr-3 text-destructive whitespace-nowrap">
                              ৳ {formatMoney(day.expenses)}
                            </td>
                            <td className="py-2.5 pr-3 text-rose-700 whitespace-nowrap">
                              ৳ {formatMoney(day.purchasePaid)}
                            </td>
                            <td
                              className={`py-2.5 pr-3 font-semibold whitespace-nowrap ${
                                day.cashBalance >= 0 ? 'text-[#3E2723]' : 'text-destructive'
                              }`}
                            >
                              ৳ {formatMoney(day.cashBalance)}
                            </td>
                            <td
                              className={`py-2.5 font-bold whitespace-nowrap text-right ${
                                day.netProfit >= 0 ? 'text-emerald-700' : 'text-destructive'
                              }`}
                            >
                              ৳ {formatMoney(day.netProfit)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Recent Invoices + Low Stock Watchlist */}
          <div className="space-y-6">
            {/* Recent Invoices Feed */}
            <Card className="rounded-2xl border-border shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between pb-3 border-b">
                <CardTitle className="text-base font-bold">Recent Sales</CardTitle>
                <Link
                  href="/invoices"
                  className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-0.5"
                >
                  View All <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </CardHeader>
              <CardContent className="pt-3">
                {recentSales.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-6 text-center">No sales yet.</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {recentSales.map((sale: any) => (
                      <li key={sale.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">
                            {sale.customer?.name || 'Walk-in Customer'}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {sale.invoiceNo} • {formatDateBD(sale.createdAt)}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold text-foreground tabular-nums">
                            ৳ {formatMoney(sale.netTotal)}
                          </p>
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              sale.status === 'RETURNED'
                                ? 'bg-rose-100 text-rose-700'
                                : Number(sale.due || 0) > 0
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {sale.status === 'RETURNED'
                              ? 'RETURNED'
                              : Number(sale.due || 0) > 0
                              ? `DUE ৳${formatCompact(Number(sale.due))}`
                              : 'PAID'}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            {/* Low Stock Watchlist */}
            <Card className="rounded-2xl border-border shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between pb-3 border-b">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-destructive" />
                  Low Stock Alerts
                  {lowStockItems.length > 0 && (
                    <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-bold text-destructive">
                      {lowStockItems.length}
                    </span>
                  )}
                </CardTitle>
                <Link
                  href="/inventory"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Inventory
                </Link>
              </CardHeader>
              <CardContent className="pt-3">
                {lowStockItems.length === 0 ? (
                  <div className="py-6 text-center text-sm text-emerald-700 font-medium flex flex-col items-center gap-1.5">
                    <Package className="h-6 w-6 opacity-70" />
                    <span>All products have healthy stock!</span>
                  </div>
                ) : (
                  <ul className="space-y-2.5">
                    {lowStockItems.map((item: any) => (
                      <li
                        key={item.id}
                        className="rounded-xl border border-destructive/20 bg-destructive/5 px-3.5 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-semibold text-foreground truncate">
                            {item.name}
                          </p>
                          <p className="text-[11px] font-medium text-destructive">
                            Only {item.stock} left in stock
                          </p>
                        </div>
                        <Link
                          href={`/inventory/view?id=${item.id}`}
                          className="shrink-0 rounded-lg bg-white border border-border px-2.5 py-1 text-xs font-semibold text-primary hover:bg-muted transition-colors"
                        >
                          Restock
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
