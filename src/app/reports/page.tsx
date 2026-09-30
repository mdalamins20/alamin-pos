'use client';
import AppLayout from '@/components/AppLayout';

import Sidebar from '../../components/Sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { FileText, Download, Activity } from 'lucide-react';
import { useGetSalesReportQuery } from '../../store/apiSlice';

export default function ReportsPage() {
  const { data: sales, isLoading } = useGetSalesReportQuery({});
  return (
    <div className="flex h-screen w-full bg-background">
      <Sidebar />
      <div className="flex-1 p-8 overflow-y-auto">
        <h1 className="text-3xl font-bold text-foreground mb-6">Reports & Analytics</h1>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <Card className="hover:border-primary cursor-pointer transition-colors">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Sales Report</CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground mb-4">Daily, weekly, or monthly sales summary.</p>
              <button className="flex items-center gap-2 text-primary text-sm font-medium hover:underline"><Download size={16}/> Export PDF/Excel</button>
            </CardContent>
          </Card>
          
          <Card className="hover:border-primary cursor-pointer transition-colors">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Stock Report</CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground mb-4">Current inventory levels and low stock items.</p>
              <button className="flex items-center gap-2 text-primary text-sm font-medium hover:underline"><Download size={16}/> Export PDF/Excel</button>
            </CardContent>
          </Card>

          <Card className="hover:border-primary cursor-pointer transition-colors">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Due & Collections</CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground mb-4">Customer dues and supplier payables.</p>
              <button className="flex items-center gap-2 text-primary text-sm font-medium hover:underline"><Download size={16}/> Export PDF/Excel</button>
            </CardContent>
          </Card>
        </div>

        <Card className="mt-8">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Activity size={20}/> Recent Sales Transactions</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p>Loading sales data...</p>
            ) : sales && sales.length > 0 ? (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b">
                    <th className="py-2">Date</th>
                    <th className="py-2">Customer</th>
                    <th className="py-2">Payment</th>
                    <th className="py-2">Net Total</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.slice(0, 10).map((sale: any) => (
                    <tr key={sale.id} className="border-b hover:bg-muted/50">
                      <td className="py-2">{new Date(sale.createdAt).toLocaleString()}</td>
                      <td className="py-2">{sale.customer?.name || 'Walk-in Customer'}</td>
                      <td className="py-2">{sale.paymentMethod}</td>
                      <td className="py-2 font-bold text-primary">৳ {sale.netTotal}</td>
                      <td className="py-2">
                        <span className={`px-2 py-1 rounded-full text-xs font-bold ${
                          sale.due > 0 ? 'bg-red-100 text-red-800' :
                          sale.status === 'COMPLETED' ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'
                        }`}>
                          {sale.due > 0 ? 'DUE' : sale.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-muted-foreground">No recent sales found.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
