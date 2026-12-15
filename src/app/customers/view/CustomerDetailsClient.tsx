'use client';
import AppLayout from '@/components/AppLayout';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { useDynamicRouteId } from '../../../lib/useDynamicRouteId';
import { formatDateBD } from '../../../lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card';
import { Input } from '../../../components/ui/input';
import {
  useGetCustomerQuery,
  usePayDueMutation,
  useGetPaymentMethodsQuery,
} from '../../../store/apiSlice';

export default function CustomerDetailsPage() {
  const customerId = useDynamicRouteId();
  const { data: customer, isLoading } = useGetCustomerQuery(customerId, { skip: !customerId });
  const { data: paymentMethodsList = [] } = useGetPaymentMethodsQuery({});
  const [payDue] = usePayDueMutation();

  const activePaymentMethods = useMemo(() => {
    const active = (paymentMethodsList || []).filter((pm: any) => pm.isActive !== false && pm.name);
    return active.length > 0
      ? active.map((pm: any) => String(pm.name).trim().toUpperCase())
      : ['CASH', 'BKASH', 'NAGAD', 'BANK', 'CARD'];
  }, [paymentMethodsList]);

  const [payingSale, setPayingSale] = useState<any>(null);
  const [payAmount, setPayAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [isPaying, setIsPaying] = useState(false);

  const handlePayDueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPaying || !payingSale) return;
    const amt = parseFloat(payAmount);
    if (isNaN(amt) || amt <= 0 || amt > Number(payingSale.due || 0)) {
      toast.error('Enter a valid amount between 1 and the remaining due balance.');
      return;
    }
    setIsPaying(true);
    try {
      await payDue({
        id: payingSale.id,
        amount: amt,
        paymentMethod: paymentMethod || activePaymentMethods[0] || 'CASH',
      }).unwrap();
      toast.success(`Recorded ৳ ${amt.toFixed(2)} payment for ${payingSale.invoiceNo}!`);
      setPayingSale(null);
      setPayAmount('');
    } catch (err: any) {
      toast.error(err?.message || err?.data?.message || 'Failed to record payment.');
    } finally {
      setIsPaying(false);
    }
  };

  if (isLoading || !customerId) {
    return (
      <AppLayout>
        <div className="flex-1 p-4 sm:p-8">
          <p className="text-muted-foreground">Loading customer details...</p>
        </div>
      </AppLayout>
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
            <CardContent className="space-y-2 text-sm">
              <p><span className="font-medium text-muted-foreground">Name:</span> {customer.name}</p>
              <p><span className="font-medium text-muted-foreground">Phone:</span> {customer.phone}</p>
              {customer.phone2 && <p><span className="font-medium text-muted-foreground">Alt Phone:</span> {customer.phone2}</p>}
              {customer.email && <p><span className="font-medium text-muted-foreground">Email:</span> {customer.email}</p>}
              <p><span className="font-medium text-muted-foreground">Address:</span> {customer.address || 'Not provided'}</p>
              {customer.notes && <p><span className="font-medium text-muted-foreground">Notes:</span> {customer.notes}</p>}
            </CardContent>
          </Card>

          <Card className="col-span-1">
            <CardHeader>
              <CardTitle>Points &amp; Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p>
                <span className="font-medium text-muted-foreground">Total Due:</span>{' '}
                <span className={`font-bold text-lg ${Number(customer.totalDue || 0) > 0 ? 'text-destructive' : 'text-emerald-600'}`}>
                  ৳ {Number(customer.totalDue || 0).toFixed(2)}
                </span>
              </p>
              <p>
                <span className="font-medium text-muted-foreground">Loyalty Points:</span>{' '}
                <span className="text-primary font-bold text-lg">{customer.loyaltyPoints || 0} pts</span>
              </p>
              <p className="text-xs text-muted-foreground">
                Earn rate: 1 pt per ৳100 paid · Redeemable in POS (1 pt = ৳1)
              </p>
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
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b bg-muted/30">
                      <th className="py-3 px-4 font-semibold">Invoice No</th>
                      <th className="py-3 px-4 font-semibold">Date</th>
                      <th className="py-3 px-4 font-semibold text-right">Net Total</th>
                      <th className="py-3 px-4 font-semibold text-right">Paid</th>
                      <th className="py-3 px-4 font-semibold text-right">Due</th>
                      <th className="py-3 px-4 font-semibold text-center">Status</th>
                      <th className="py-3 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customer.sales.map((sale: any) => (
                      <tr key={sale.id} className="border-b hover:bg-muted/50">
                        <td className="py-3 px-4 font-medium">{sale.invoiceNo || `INV-${String(sale.id).slice(-6)}`}</td>
                        <td className="py-3 px-4 text-muted-foreground">{formatDateBD(sale.createdAt)}</td>
                        <td className="py-3 px-4 text-right font-semibold">৳ {Number(sale.netTotal || 0).toFixed(2)}</td>
                        <td className="py-3 px-4 text-right text-green-600 font-semibold">৳ {Number(sale.paid || 0).toFixed(2)}</td>
                        <td className="py-3 px-4 text-right text-red-500 font-semibold">৳ {Number(sale.due || 0).toFixed(2)}</td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2 py-1 rounded text-xs font-bold ${
                              sale.status === 'RETURNED'
                                ? 'bg-rose-100 text-rose-700'
                                : Number(sale.due || 0) > 0
                                ? 'bg-red-100 text-red-800'
                                : 'bg-green-100 text-green-800'
                            }`}
                          >
                            {sale.status === 'RETURNED' ? 'RETURNED' : Number(sale.due || 0) > 0 ? 'DUE' : sale.status || 'COMPLETED'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {sale.status !== 'RETURNED' && Number(sale.due || 0) > 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                setPayingSale(sale);
                                setPayAmount(String(sale.due));
                                setPaymentMethod(activePaymentMethods[0] || 'CASH');
                              }}
                              className="px-3 py-1 rounded bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 cursor-pointer"
                            >
                              Pay Due
                            </button>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {payingSale && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <Card className="w-full max-w-md">
              <CardHeader className="border-b pb-3">
                <CardTitle>Pay Due — {payingSale.invoiceNo}</CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <form onSubmit={handlePayDueSubmit} className="space-y-4">
                  <div className="flex justify-between items-center bg-red-50 p-3 rounded border border-red-100">
                    <span className="text-sm font-semibold text-red-700">Remaining Due:</span>
                    <span className="text-lg font-bold text-red-700">৳ {Number(payingSale.due || 0).toFixed(2)}</span>
                  </div>
                  <div>
                    <label className="text-sm font-medium block mb-1">Payment Method</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      {activePaymentMethods.map((pm: string) => (
                        <option key={pm} value={pm}>{pm}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-medium block mb-1">Amount (৳)</label>
                    <Input
                      type="number"
                      required
                      min="1"
                      max={payingSale.due}
                      step="0.01"
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-3 border-t">
                    <button
                      type="button"
                      onClick={() => setPayingSale(null)}
                      className="px-4 py-2 border rounded-md text-sm cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isPaying}
                      className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {isPaying ? 'Recording...' : 'Confirm Payment'}
                    </button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
