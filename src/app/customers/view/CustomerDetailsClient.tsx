'use client';
import AppLayout from '@/components/AppLayout';

import { useDynamicRouteId } from '../../../lib/useDynamicRouteId';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card';
import { useGetCustomerQuery } from '../../../store/apiSlice';
import Link from 'next/link';

export default function CustomerDetailsPage() {
  const customerId = useDynamicRouteId();
  const { data: customer, isLoading } = useGetCustomerQuery(customerId, { skip: !customerId });

  if (isLoading || !customerId) {
    return (
      <AppLayout><div className="flex-1 p-4 sm:p-8"><p className="text-muted-foreground">Loading customer details...</p></div></AppLayout>
    );
  }

  if (!customer) {
    return (
      <AppLayout>
        <div className="flex-1 p-4 sm:p-8 space-y-4">
          <p className="text-lg font-semibold">Customer not found.</p>
          <Link href="/customers" className="inline-block px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm">
            Back to Customers
          </Link>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="flex-1 p-4 sm:p-8 overflow-y-auto">
        <div className="mb-6 flex justify-between items-center gap-4">
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Customer Details</h1>
          <Link href="/customers" className="px-4 py-2 bg-secondary text-secondary-foreground rounded-md text-sm">
            Back to Customers
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card className="col-span-1 md:col-span-2">
            <CardHeader>
              <CardTitle>Profile Info</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <p><span className="font-medium text-muted-foreground">Name:</span> {customer.name}</p>
              <p><span className="font-medium text-muted-foreground">Phone:</span> {customer.phone}</p>
              {customer.phone2 && <p><span className="font-medium text-muted-foreground">Alt Phone:</span> {customer.phone2}</p>}
              <p><span className="font-medium text-muted-foreground">Address:</span> {customer.address || 'N/A'}</p>
            </CardContent>
          </Card>

          <Card className="col-span-1">
            <CardHeader>
              <CardTitle>Points &amp; Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <p>
                <span className="font-medium text-muted-foreground">Total Due:</span>{' '}
                <span className={`font-bold text-lg ${Number(customer.totalDue || 0) > 0 ? 'text-destructive' : 'text-emerald-600'}`}>
                  ৳ {Number(customer.totalDue || 0).toFixed(2)}
                </span>
              </p>
              <p><span className="font-medium text-muted-foreground">Loyalty Points:</span> <span className="text-primary font-bold text-lg">{customer.loyaltyPoints || 0}</span></p>
              <p><span className="font-medium text-muted-foreground">Total Invoices:</span> {customer.sales?.length || 0}</p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Sales History</CardTitle>
          </CardHeader>
          <CardContent>
            {!customer.sales || customer.sales.length === 0 ? (
              <p className="text-muted-foreground">No sales found for this customer.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b bg-muted/30">
                      <th className="py-3 px-4 font-semibold text-sm">Invoice No</th>
                      <th className="py-3 px-4 font-semibold text-sm">Date</th>
                      <th className="py-3 px-4 font-semibold text-sm text-right">Net Total</th>
                      <th className="py-3 px-4 font-semibold text-sm text-right">Paid</th>
                      <th className="py-3 px-4 font-semibold text-sm text-right">Due</th>
                      <th className="py-3 px-4 font-semibold text-sm text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customer.sales.map((sale: any) => (
                      <tr key={sale.id} className="border-b hover:bg-muted/50">
                        <td className="py-3 px-4 font-medium">{sale.invoiceNo || `INV-${String(sale.id).slice(-6)}`}</td>
                        <td className="py-3 px-4 text-sm text-muted-foreground">
                          {sale.createdAt ? new Date(sale.createdAt).toLocaleDateString() : 'N/A'}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold">৳ {Number(sale.netTotal || 0).toFixed(2)}</td>
                        <td className="py-3 px-4 text-right text-green-600 font-semibold">৳ {Number(sale.paid || 0).toFixed(2)}</td>
                        <td className="py-3 px-4 text-right text-red-500 font-semibold">৳ {Number(sale.due || 0).toFixed(2)}</td>
                        <td className="py-3 px-4 text-center">
                          <span className={`px-2 py-1 rounded text-xs font-bold ${
                            sale.status === 'RETURNED' ? 'bg-rose-100 text-rose-700' :
                            Number(sale.due || 0) > 0 ? 'bg-red-100 text-red-800' :
                            sale.status === 'COMPLETED' ? 'bg-green-100 text-green-800' :
                            sale.status === 'HOLD' ? 'bg-yellow-100 text-yellow-800' : 'bg-gray-100 text-gray-800'
                          }`}>
                            {sale.status === 'RETURNED' ? 'RETURNED' : Number(sale.due || 0) > 0 ? 'DUE' : (sale.status || 'COMPLETED')}
                          </span>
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
    </AppLayout>
  );
}
