'use client';
import AppLayout from '@/components/AppLayout';

import { useParams } from 'next/navigation';
import Sidebar from '../../../components/Sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card';
import { useGetCustomerQuery } from '../../../store/apiSlice';
import Link from 'next/link';

export default function CustomerDetailsPage() {
  const params = useParams();
  const customerId = params.id as string;
  const { data: customer, isLoading } = useGetCustomerQuery(customerId);

  if (isLoading) {
    return (
      <div className="flex h-screen w-full bg-background">
        <Sidebar />
        <div className="flex-1 p-8">
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="flex h-screen w-full bg-background">
        <Sidebar />
        <div className="flex-1 p-8">
          <p>Customer not found.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full bg-background">
      <Sidebar />
      <div className="flex-1 p-8 overflow-y-auto">
        <div className="mb-6 flex justify-between items-center">
          <h1 className="text-3xl font-bold text-foreground">Customer Details</h1>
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
              <CardTitle>Points & Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <p><span className="font-medium text-muted-foreground">Loyalty Points:</span> <span className="text-primary font-bold text-lg">{customer.loyaltyPoints}</span></p>
              <p><span className="font-medium text-muted-foreground">Total Invoices:</span> {customer.sales?.length || 0}</p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Sales History</CardTitle>
          </CardHeader>
          <CardContent>
            {customer.sales?.length === 0 ? (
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
                    {customer.sales?.map((sale: any) => (
                      <tr key={sale.id} className="border-b hover:bg-muted/50">
                        <td className="py-3 px-4 font-medium">{sale.invoiceNo || `INV-${sale.id.toString().padStart(4, '0')}`}</td>
                        <td className="py-3 px-4 text-sm text-muted-foreground">{new Date(sale.createdAt).toLocaleDateString()}</td>
                        <td className="py-3 px-4 text-right font-semibold">৳ {sale.netTotal}</td>
                        <td className="py-3 px-4 text-right text-green-600 font-semibold">৳ {sale.paid}</td>
                        <td className="py-3 px-4 text-right text-red-500 font-semibold">৳ {sale.due}</td>
                        <td className="py-3 px-4 text-center">
                          <span className={`px-2 py-1 rounded text-xs font-bold ${
                            sale.due > 0 ? 'bg-red-100 text-red-800' :
                            sale.status === 'COMPLETED' ? 'bg-green-100 text-green-800' : 
                            sale.status === 'HOLD' ? 'bg-yellow-100 text-yellow-800' : 'bg-gray-100 text-gray-800'
                          }`}>
                            {sale.due > 0 ? 'DUE' : sale.status}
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
    </div>
  );
}
