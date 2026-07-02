'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Sidebar from '../../components/Sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { DollarSign, PackageOpen, Users, AlertTriangle, TrendingUp, Calendar } from 'lucide-react';
import { Input } from '../../components/ui/input';

export default function Dashboard() {
  const router = useRouter();
  
  const todayStr = new Date().toISOString().split('T')[0];
  const currentMonthStr = todayStr.substring(0, 7); // YYYY-MM

  const [dailyDate, setDailyDate] = useState(todayStr);
  const [monthlyMonth, setMonthlyMonth] = useState(currentMonthStr);

  const [overallStats, setOverallStats] = useState<any>(null);
  const [dailyStats, setDailyStats] = useState<any>(null);
  const [monthlyStats, setMonthlyStats] = useState<any>(null);
  const [alerts, setAlerts] = useState<any[]>([]);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      router.push('/login');
      return;
    }

    const fetchOverall = async () => {
      try {
        const shopIds = localStorage.getItem('selectedShops');
        const headers: any = { Authorization: `Bearer ${token}` };
        if (shopIds) headers['x-shop-ids'] = shopIds;

        const res = await fetch(`http://localhost:3001/reports/dashboard-stats`, { headers });
        if (res.ok) {
          const data = await res.json();
          setOverallStats(data);
          setAlerts(data.alerts || []);
        }
      } catch (err) {}
    };

    fetchOverall();
  }, [router]);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;

    const fetchDaily = async () => {
      try {
        const shopIds = localStorage.getItem('selectedShops');
        const headers: any = { Authorization: `Bearer ${token}` };
        if (shopIds) headers['x-shop-ids'] = shopIds;

        const res = await fetch(`http://localhost:3001/reports/dashboard-stats?startDate=${dailyDate}&endDate=${dailyDate}`, { headers });
        if (res.ok) {
          setDailyStats(await res.json());
        }
      } catch (err) {}
    };

    fetchDaily();
  }, [dailyDate]);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;

    const fetchMonthly = async () => {
      if (!monthlyMonth) return;
      const [year, month] = monthlyMonth.split('-');
      const firstDay = new Date(Number(year), Number(month) - 1, 1).toISOString().split('T')[0];
      const lastDay = new Date(Number(year), Number(month), 0).toISOString().split('T')[0];

      try {
        const shopIds = localStorage.getItem('selectedShops');
        const headers: any = { Authorization: `Bearer ${token}` };
        if (shopIds) headers['x-shop-ids'] = shopIds;

        const res = await fetch(`http://localhost:3001/reports/dashboard-stats?startDate=${firstDay}&endDate=${lastDay}`, { headers });
        if (res.ok) {
          setMonthlyStats(await res.json());
        }
      } catch (err) {}
    };

    fetchMonthly();
  }, [monthlyMonth]);

  return (
    <div className="flex h-screen w-full bg-background">
      <Sidebar />
      <div className="flex-1 overflow-y-auto p-8">
        <h1 className="mb-6 text-3xl font-bold text-foreground">Dashboard</h1>
        
        {/* Overall Stats */}
        <div className="mb-8">
          <h2 className="text-xl font-bold mb-4">Overall Totals (Lifetime)</h2>
          {!overallStats ? <p>Loading...</p> : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-5">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
                  <DollarSign className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">৳ {overallStats.totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Gross Profit</CardTitle>
                  <TrendingUp className="h-4 w-4 text-success" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-success">৳ {overallStats.totalProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Total Sales</CardTitle>
                  <PackageOpen className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{overallStats.totalSales}</div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Customers</CardTitle>
                  <Users className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{overallStats.totalCustomers}</div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Alerts</CardTitle>
                  <AlertTriangle className="h-4 w-4 text-destructive" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{alerts.length}</div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-8">
            
            {/* Daily Grid */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Daily Breakdown</CardTitle>
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <Input 
                    type="date" 
                    value={dailyDate} 
                    onChange={e => setDailyDate(e.target.value)}
                    className="w-40"
                  />
                </div>
              </CardHeader>
              <CardContent>
                {!dailyStats ? <p>Loading...</p> : dailyStats.dailyStats.length === 0 ? (
                  <p className="text-muted-foreground">No sales on this date.</p>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b">
                        <th className="py-2">Date</th>
                        <th className="py-2">Sales Count</th>
                        <th className="py-2">Revenue</th>
                        <th className="py-2 text-success">Profit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dailyStats.dailyStats.map((day: any) => (
                        <tr key={day.date} className="border-b hover:bg-muted/50">
                          <td className="py-2 font-medium">{day.date}</td>
                          <td className="py-2">{day.salesCount}</td>
                          <td className="py-2">৳ {day.revenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                          <td className="py-2 font-bold text-success">৳ {day.profit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>

            {/* Monthly Grid */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Monthly Breakdown</CardTitle>
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <Input 
                    type="month" 
                    value={monthlyMonth} 
                    onChange={e => setMonthlyMonth(e.target.value)}
                    className="w-40"
                  />
                </div>
              </CardHeader>
              <CardContent>
                {!monthlyStats ? <p>Loading...</p> : (
                  <div className="mb-4 flex gap-6 text-sm font-semibold p-3 bg-muted rounded-md">
                    <div>Monthly Revenue: <span className="text-primary">৳ {monthlyStats.totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
                    <div>Monthly Profit: <span className="text-success">৳ {monthlyStats.totalProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
                  </div>
                )}
                
                {!monthlyStats ? null : monthlyStats.dailyStats.length === 0 ? (
                  <p className="text-muted-foreground">No sales in this month.</p>
                ) : (
                  <div className="overflow-x-auto max-h-[300px]">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b">
                          <th className="py-2">Date</th>
                          <th className="py-2">Sales Count</th>
                          <th className="py-2">Revenue</th>
                          <th className="py-2 text-success">Profit</th>
                        </tr>
                      </thead>
                      <tbody>
                        {monthlyStats.dailyStats.map((day: any) => (
                          <tr key={day.date} className="border-b hover:bg-muted/50">
                            <td className="py-2 font-medium">{day.date}</td>
                            <td className="py-2">{day.salesCount}</td>
                            <td className="py-2">৳ {day.revenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                            <td className="py-2 font-bold text-success">৳ {day.profit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

          </div>

          <div>
            <Card>
              <CardHeader>
                <CardTitle>Recent Alerts (Live)</CardTitle>
              </CardHeader>
              <CardContent>
                {alerts.length === 0 ? (
                  <p className="text-muted-foreground">No recent alerts.</p>
                ) : (
                  <ul className="space-y-3">
                    {alerts.map((alert: any, i: number) => (
                      <li key={i} className={`rounded-md border p-3 ${alert.type === 'LOW_STOCK' ? 'border-destructive bg-destructive/10 text-destructive' : 'border-amber-500 bg-amber-50 text-amber-700'}`}>
                        <strong>{alert.type.replace('_', ' ')}:</strong> {alert.message}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

      </div>
    </div>
  );
}
