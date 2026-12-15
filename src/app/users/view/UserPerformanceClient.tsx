'use client';
import AppLayout from '@/components/AppLayout';

import { useState, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useDynamicRouteId } from '../../../lib/useDynamicRouteId';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card';
import { useGetUserQuery, useGetUserSalesQuery, useSetUserTargetMutation } from '../../../store/apiSlice';
import { downloadInvoicePDF } from '../../../utils/pdfGenerator';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell, ReferenceLine } from 'recharts';
import { ArrowLeft, Target, TrendingUp, Calendar, Filter, Edit } from 'lucide-react';
import { format } from 'date-fns';
import { getImageUrl, formatDateBD } from '../../../lib/utils';
import Link from 'next/link';
import toast from 'react-hot-toast';

export default function UserPerformancePage() {
  const router = useRouter();
  const userId = useDynamicRouteId();

  const { data: user, isLoading: isLoadingUser } = useGetUserQuery(userId, { skip: !userId });
  const { data: sales, isLoading: isLoadingSales } = useGetUserSalesQuery(userId, { skip: !userId });

  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  
  const [filterMonth, setFilterMonth] = useState<string>('');
  const [filterYear, setFilterYear] = useState<string>(new Date().getFullYear().toString());

  const [setUserTarget] = useSetUserTargetMutation();
  const [isEditTargetModalOpen, setIsEditTargetModalOpen] = useState(false);
  const [editTargetMonth, setEditTargetMonth] = useState<number>(new Date().getMonth() + 1);
  const [editTargetYear, setEditTargetYear] = useState<number>(new Date().getFullYear());
  const [editTargetAmount, setEditTargetAmount] = useState<string>('');

  const printRef = useRef(null);
  const handlePrint = () => {
    downloadInvoicePDF('user-invoice-print-section', selectedInvoice?.invoiceNo || 'Invoice');
  };

  const salesTarget = user?.salesTarget || 0;

  const targetYear = filterYear || new Date().getFullYear().toString();

  const currentYearInt = new Date().getFullYear();
  const yearOptions = [];
  for (let y = 2024; y <= Math.max(2024, currentYearInt + 1); y++) {
    yearOptions.push(y);
  }

  // Process data for charts
  const chartData = useMemo(() => {
    const data: any[] = [];
    for (let i = 0; i < 12; i++) {
      const monthName = new Date(Number(targetYear), i).toLocaleString('default', { month: 'short' });
      const monthKey = `${monthName} ${targetYear}`;
      
      const customTarget = user?.targets?.find((t: any) => t.year === Number(targetYear) && t.month === (i + 1));
      const targetAmount = customTarget ? customTarget.amount : salesTarget;

      data.push({
        name: monthKey,
        Sales: 0,
        Target: targetAmount
      });
    }

    if (sales && sales.length) {
      sales.forEach((sale: any) => {
        if (sale.status === 'RETURNED') return;
        const date = new Date(sale.createdAt);
        if (date.getFullYear().toString() === targetYear) {
          const monthIndex = date.getMonth();
          data[monthIndex].Sales += Number(sale.netTotal) || 0;
        }
      });
    }

    return data;
  }, [sales, salesTarget, targetYear, user?.targets]);

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const salesVal = payload.find((p: any) => p.dataKey === 'Sales')?.value || 0;
      const targetVal = payload.find((p: any) => p.dataKey === 'Target')?.value || 0;
      const perc = targetVal > 0 ? ((salesVal / targetVal) * 100).toFixed(1) : 100;
      return (
        <div className="bg-background border border-border p-3 rounded-md shadow-lg text-sm">
          <p className="font-bold mb-2 text-foreground">{label}</p>
          <p className="text-green-600 font-medium">Sales: ৳ {salesVal.toLocaleString()}</p>
          <p className="text-red-500 font-medium">Target: ৳ {targetVal.toLocaleString()}</p>
          <div className="border-t mt-2 pt-1">
            <p className="text-primary font-bold">Achieved: {perc}%</p>
          </div>
        </div>
      );
    }
    return null;
  };

  // Current Month Performance
  const currentMonthDate = new Date();
  const currentMonthStr = currentMonthDate.toLocaleString('default', { month: 'short' }) + ' ' + currentMonthDate.getFullYear();
  const currentMonthSales = chartData.find(d => d.name === currentMonthStr)?.Sales || 0;
  
  const currentCustomTarget = user?.targets?.find((t: any) => t.year === currentMonthDate.getFullYear() && t.month === (currentMonthDate.getMonth() + 1));
  const activeCurrentTarget = currentCustomTarget ? currentCustomTarget.amount : salesTarget;

  const targetAchievedPercent = activeCurrentTarget > 0 ? Math.min((currentMonthSales / activeCurrentTarget) * 100, 100) : 100;
  
  const filteredSales = sales?.filter((sale: any) => {
    const date = new Date(sale.createdAt);
    if (filterYear && date.getFullYear().toString() !== filterYear) return false;
    if (filterMonth && (date.getMonth() + 1).toString() !== filterMonth) return false;
    return true;
  });

  const totalFilteredSales = filteredSales?.reduce((acc: number, curr: any) => acc + (curr.status === 'RETURNED' ? 0 : (Number(curr.netTotal) || 0)), 0) || 0;

  if (isLoadingUser || !userId) return <AppLayout><div className="p-8 text-muted-foreground">Loading user...</div></AppLayout>;
  if (!user) return <AppLayout><div className="p-8">User not found.</div></AppLayout>;

  return (
    <AppLayout>
      <div className="no-print w-full flex h-full">
        <div className="flex-1 p-4 sm:p-8 overflow-y-auto">
          
          <div className="flex items-center gap-4 mb-6">
            <button onClick={() => router.back()} className="p-2 bg-muted rounded-full hover:bg-muted/80">
              <ArrowLeft size={20} />
            </button>
            <div>
              <h1 className="text-3xl font-bold text-foreground">{user.name}'s Performance</h1>
              <p className="text-muted-foreground">{user.role?.name} - {user.shop?.name}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <Card>
              <CardContent className="pt-6 flex flex-col items-center justify-center text-center relative">
                <button 
                  onClick={() => {
                    setEditTargetAmount(activeCurrentTarget.toString());
                    setIsEditTargetModalOpen(true);
                  }}
                  className="absolute top-4 right-4 p-2 text-muted-foreground hover:bg-muted hover:text-foreground rounded-full transition-colors"
                  title="Edit Custom Target"
                >
                  <Edit size={18} />
                </button>
                <Target size={40} className="text-primary mb-2" />
                <h3 className="text-xl font-bold text-muted-foreground">Monthly Target</h3>
                <p className="text-3xl font-bold mt-2">৳ {activeCurrentTarget.toLocaleString()}</p>
                {currentCustomTarget && <p className="text-xs text-green-600 font-semibold mt-1">Custom Target Active</p>}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6 flex flex-col items-center justify-center text-center">
                <TrendingUp size={40} className={`mb-2 ${currentMonthSales >= activeCurrentTarget ? 'text-green-500' : 'text-blue-500'}`} />
                <h3 className="text-xl font-bold text-muted-foreground">Current Month Sales</h3>
                <p className="text-3xl font-bold mt-2">৳ {currentMonthSales.toLocaleString()}</p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <h3 className="text-lg font-bold mb-4 text-center">Target Achieved</h3>
                <div className="w-full bg-gray-200 rounded-full h-4 mb-2">
                  <div 
                    className={`h-4 rounded-full ${targetAchievedPercent >= 100 ? 'bg-green-500' : 'bg-primary'}`} 
                    style={{ width: `${targetAchievedPercent}%` }}
                  ></div>
                </div>
                <div className="flex justify-between text-sm font-semibold">
                  <span>{targetAchievedPercent.toFixed(1)}% Completed</span>
                  {targetAchievedPercent < 100 && (
                    <span className="text-red-500">৳ {(activeCurrentTarget - currentMonthSales).toLocaleString()} Left</span>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="mb-8">
            <CardHeader>
              <CardTitle>Sales Performance Graph</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-[400px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="name" tick={{fontSize: 12}} />
                    <YAxis tick={{fontSize: 12}} />
                    <Tooltip content={<CustomTooltip />} cursor={{fill: 'rgba(0,0,0,0.05)'}} />
                    <Legend />
                    <Bar dataKey="Sales" radius={[4, 4, 0, 0]}>
                      {chartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.Sales >= entry.Target ? '#22c55e' : '#3b82f6'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Sales History</CardTitle>
              <div className="flex gap-4 items-center">
                <Filter size={16} className="text-muted-foreground" />
                <select 
                  className="border rounded p-2 text-sm"
                  value={filterMonth}
                  onChange={(e) => setFilterMonth(e.target.value)}
                >
                  <option value="">All Months</option>
                  {[...Array(12)].map((_, i) => (
                    <option key={i+1} value={i+1}>{new Date(0, i).toLocaleString('default', { month: 'long' })}</option>
                  ))}
                </select>
                <select 
                  className="border rounded p-2 text-sm"
                  value={filterYear}
                  onChange={(e) => setFilterYear(e.target.value)}
                >
                  <option value="">All Years</option>
                  {yearOptions.map(y => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
            </CardHeader>
            <CardContent>
              {isLoadingSales ? <p>Loading sales data...</p> : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-muted/50 border-b">
                        <th className="py-3 px-4 font-semibold text-sm">Date</th>
                        <th className="py-3 px-4 font-semibold text-sm">Invoice No</th>
                        <th className="py-3 px-4 font-semibold text-sm">Shop/Company</th>
                        <th className="py-3 px-4 font-semibold text-sm text-right">Net Total</th>
                        <th className="py-3 px-4 font-semibold text-sm text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredSales?.map((s: any) => (
                        <tr key={s.id} className="border-b hover:bg-muted/30">
                          <td className="py-3 px-4">{formatDateBD(s.createdAt)}</td>
                          <td className="py-3 px-4 font-semibold text-primary">{s.invoiceNo}</td>
                          <td className="py-3 px-4">{s.shop?.name || 'Main Branch'}</td>
                          <td className="py-3 px-4 text-right font-semibold text-green-700">৳ {Number(s.netTotal || 0).toLocaleString()}</td>
                          <td className="py-3 px-4 text-center">
                            <button 
                              onClick={() => setSelectedInvoice(s)}
                              className="px-3 py-1 bg-secondary text-secondary-foreground rounded text-sm hover:bg-muted"
                            >
                              View Invoice
                            </button>
                          </td>
                        </tr>
                      ))}
                      {(!filteredSales || filteredSales.length === 0) && (
                        <tr><td colSpan={5} className="py-6 text-center text-muted-foreground">No sales found for the selected period.</td></tr>
                      )}
                    </tbody>
                    {filteredSales && filteredSales.length > 0 && (
                      <tfoot>
                        <tr className="bg-primary/10 border-t-2 border-primary">
                          <td colSpan={3} className="py-4 px-4 font-bold text-right text-foreground text-lg">Total Sales:</td>
                          <td className="py-4 px-4 text-right font-bold text-primary text-lg">৳ {totalFilteredSales.toLocaleString()}</td>
                          <td></td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Invoice Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] flex flex-col">
            <div className="no-print p-4 border-b flex justify-between items-center bg-gray-50 rounded-t-lg">
              <h2 className="text-xl font-bold">Sale Invoice</h2>
              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                <button 
                  onClick={handlePrint} 
                  className="px-4 py-2 bg-primary text-white rounded-lg font-medium shadow-sm hover:bg-primary/90 inline-flex items-center gap-2 text-sm cursor-pointer whitespace-nowrap transition-colors"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                  Download PDF
                </button>
                <button
                  onClick={() => window.print()}
                  className="px-4 py-2 bg-emerald-600 text-white rounded-lg font-medium shadow-sm hover:bg-emerald-700 inline-flex items-center gap-2 text-sm cursor-pointer whitespace-nowrap transition-colors"
                >
                  Print
                </button>
                <button 
                  onClick={() => setSelectedInvoice(null)} 
                  className="px-4 py-2 border border-gray-300 bg-white hover:bg-gray-100 text-gray-700 rounded-lg font-medium text-sm cursor-pointer whitespace-nowrap transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
            
            <div className="p-8 overflow-y-auto bg-gray-200 flex justify-center">
              <div id="user-invoice-print-section" className="p-10 text-black bg-white shadow-md relative flex flex-col" style={{ width: '210mm', minHeight: '297mm', fontFamily: 'sans-serif' }}>
                {/* Header */}
                <div className="flex justify-between items-start mb-6">
                  <div className="flex flex-col items-start gap-2">
                    {selectedInvoice.shop?.logo && (
                      <img src={getImageUrl(selectedInvoice.shop.logo)} alt="Shop Logo" className="w-24 h-24 rounded border-2 border-primary object-contain p-1" />
                    )}
                    <h2 className="text-3xl font-bold text-primary uppercase tracking-wide">{selectedInvoice.shop?.name || 'Al-Amin POS'}</h2>
                  </div>
                  <div className="text-right text-sm text-gray-800 flex flex-col items-end">
                    <p className="whitespace-pre-line">{selectedInvoice.shop?.address}</p>
                    <p className="font-bold text-primary mt-1">Phone: {selectedInvoice.shop?.phone}</p>
                  </div>
                </div>

                {/* Title Bar */}
                <div className="flex justify-end mb-8 relative">
                  <div className="absolute right-0 top-0 bottom-0 w-2/3 bg-primary/10 -z-10 rounded-l-full" style={{ transform: 'skewX(-20deg)', transformOrigin: 'top right' }}></div>
                  <div className="absolute right-0 top-0 bottom-0 w-1/2 bg-primary/10 -z-10"></div>
                  
                  <div className="py-2 pr-4 pl-12">
                    <h1 className="text-3xl font-bold text-primary">Invoice {selectedInvoice.invoiceNo}</h1>
                  </div>
                </div>

                {/* Meta Row */}
                <div className="flex mb-8 text-sm text-gray-800 bg-gray-50 p-4 rounded border border-gray-200">
                  <div className="w-1/4">
                    <p className="font-bold mb-1 text-gray-600">Invoice Date</p>
                    <p>{new Date(selectedInvoice.createdAt).toLocaleDateString('en-GB')}</p>
                  </div>
                  <div className="w-1/4">
                    <p className="font-bold mb-1 text-gray-600">Time</p>
                    <p>{new Date(selectedInvoice.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: 'numeric', hour12: true })}</p>
                  </div>
                  <div className="w-1/4">
                    <p className="font-bold mb-1 text-gray-600">Source</p>
                    <p>{selectedInvoice.invoiceNo}</p>
                  </div>
                  <div className="w-1/4">
                    <p className="font-bold mb-1 text-gray-600">Salesperson:</p>
                    <p>{selectedInvoice.sellerName || selectedInvoice.seller?.name || user?.name || 'Staff'}</p>
                  </div>
                </div>

                <table className="w-full mb-8 text-left border-collapse text-sm text-gray-800">
                  <thead>
                    <tr className="bg-primary text-primary-foreground">
                      <th className="py-3 px-4 font-semibold uppercase text-sm w-12 text-center">#</th>
                      <th className="py-3 px-4 font-semibold uppercase text-sm">Item Description</th>
                      <th className="py-3 px-4 font-semibold uppercase text-sm text-center w-24">Qty</th>
                      <th className="py-3 px-4 font-semibold uppercase text-sm text-right w-32">Unit Price</th>
                      <th className="py-3 px-4 font-semibold uppercase text-sm text-right w-32">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedInvoice.items?.map((item: any, idx: number) => (
                      <tr key={idx} className="border-b border-gray-200 hover:bg-gray-50">
                        <td className="py-3 px-4 text-gray-700 text-center">{idx + 1}</td>
                        <td className="py-3 px-4 font-medium text-gray-800">
                          {item.customName || item.name || item.product?.name || 'Product'}
                        </td>
                        <td className="py-3 px-4 text-gray-700 text-center">{item.quantity}</td>
                        <td className="py-3 px-4 text-gray-700 text-right">৳ {Number(item.unitPrice || 0).toFixed(2)}</td>
                        <td className="py-3 px-4 text-gray-800 font-semibold text-right">৳ {Number(item.total || 0).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Bottom Section */}
                <div className="flex justify-between items-start text-sm">
                  {/* Left Notes */}
                  <div className="w-1/2 text-gray-800 pr-4">
                    <p className="mb-4">Payment Communication: <span className="font-bold">{selectedInvoice.invoiceNo}</span></p>
                  </div>

                  {/* Right Totals */}
                  <div className="w-[45%]">
                    <div className="flex justify-between py-2 px-2 text-primary font-bold border-b border-gray-300 text-lg mt-2">
                      <span>Net Total</span>
                      <span>৳ {Number(selectedInvoice.netTotal || 0).toFixed(2)}</span>
                    </div>
                  </div>
                </div>

                {/* Footer terms */}
                <div className="mt-auto pt-8 border-t-2 border-gray-200 text-xs text-gray-800 pb-2">
                  <h4 className="font-bold text-gray-800 mb-2 uppercase text-sm tracking-wider">Terms & Conditions</h4>
                  <ul className="list-disc list-inside space-y-1 text-gray-600">
                    <li>Goods sold are not returnable without a valid receipt.</li>
                    <li>Warranty claims (if applicable) must be accompanied by the original invoice.</li>
                    <li>Please check your items carefully before leaving the premises.</li>
                    <li>Thank you for choosing {selectedInvoice.shop?.name || 'Al-Amin POS'}! We appreciate your business.</li>
                  </ul>
                  <p className="text-center text-xs text-gray-400 mt-6">Powered by Al-amin POS</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Target Modal */}
      {isEditTargetModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-background w-full max-w-md max-h-[90vh] overflow-y-auto rounded-lg shadow-xl p-6">
            <h2 className="text-xl font-bold mb-4">Set Custom Monthly Target</h2>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium">Month</label>
                  <select 
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm mt-1"
                    value={editTargetMonth}
                    onChange={(e) => setEditTargetMonth(Number(e.target.value))}
                  >
                    {[...Array(12)].map((_, i) => (
                      <option key={i+1} value={i+1}>{new Date(0, i).toLocaleString('default', { month: 'long' })}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium">Year</label>
                  <select 
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm mt-1"
                    value={editTargetYear}
                    onChange={(e) => setEditTargetYear(Number(e.target.value))}
                  >
                    {yearOptions.map(y => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-sm font-medium">Target Amount (৳)</label>
                <input 
                  type="number" 
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm mt-1"
                  value={editTargetAmount}
                  onChange={(e) => setEditTargetAmount(e.target.value)}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-6 pt-4 border-t">
              <button 
                onClick={() => setIsEditTargetModalOpen(false)}
                className="px-4 py-2 border rounded-md hover:bg-muted font-medium"
              >
                Cancel
              </button>
              <button 
                onClick={async () => {
                  try {
                    await setUserTarget({
                      id: userId,
                      year: editTargetYear,
                      month: editTargetMonth,
                      amount: Number(editTargetAmount)
                    }).unwrap();
                    setIsEditTargetModalOpen(false);
                  } catch (e) {
                    toast.error('Failed to set target');
                  }
                }}
                className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 font-bold"
              >
                Save Target
              </button>
            </div>
          </div>
        </div>
      )}

    </AppLayout>
  );
}