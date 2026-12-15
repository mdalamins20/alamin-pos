'use client';
import AppLayout from '@/components/AppLayout';

import { useState, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../../store';
import { useGetDuesQuery, usePayDueMutation, useGetShopsQuery, useGetPaymentMethodsQuery } from '../../store/apiSlice';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { SaleInvoiceModal } from '../../components/SaleInvoiceModal';
import { formatDateBD, matchesSelectedShops } from '../../lib/utils';
import toast from 'react-hot-toast';

export default function DuesPage() {
  const { data: rawDues = [], isLoading } = useGetDuesQuery({});
  const { data: shops = [] } = useGetShopsQuery({});
  const { data: paymentMethodsList = [] } = useGetPaymentMethodsQuery({});
  const selectedShops = useSelector((state: RootState) => state.pos.selectedShops);
  const [payDue] = usePayDueMutation();

  const dues = useMemo(
    () => rawDues.filter((s: any) => matchesSelectedShops(s.shopId, selectedShops, shops.length)),
    [rawDues, selectedShops, shops.length]
  );

  const activePaymentMethods = useMemo(() => {
    const active = (paymentMethodsList || []).filter((pm: any) => pm.isActive !== false && pm.name);
    if (active.length > 0) {
      return active.map((pm: any) => String(pm.name).trim().toUpperCase());
    }
    return ['CASH', 'BKASH', 'NAGAD', 'BANK', 'CARD'];
  }, [paymentMethodsList]);

  const [selectedSale, setSelectedSale] = useState<any>(null);
  const [isPaying, setIsPaying] = useState(false);
  const [payAmount, setPayAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<string>('CASH');
  
  // For Invoice Print
  const [showInvoice, setShowInvoice] = useState(false);
  const [paidSaleRecord, setPaidSaleRecord] = useState<any>(null);
  const [currentPaymentRecord, setCurrentPaymentRecord] = useState<any>(null);

  const handlePayDue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPaying || !selectedSale || !payAmount) return;
    
    const amount = parseFloat(payAmount);
    if (amount <= 0 || amount > selectedSale.due) {
      toast.error('Invalid amount! Must be greater than 0 and less than or equal to the due balance.');
      return;
    }

    const previousPaid = Number(selectedSale.paid || 0);
    const previousDue = Number(selectedSale.due || 0);
    const chosenMethod = paymentMethod || activePaymentMethods[0] || 'CASH';

    setIsPaying(true);
    try {
      const result = await payDue({ id: selectedSale.id, amount, paymentMethod: chosenMethod }).unwrap();
      
      const enrichedRecord = {
        ...(result || selectedSale),
        previousPaid,
        previousDue,
        lastPaymentAmount: amount,
        lastPaymentMethod: chosenMethod,
        lastPaymentDate: new Date().toISOString(),
      };
      
      setPaidSaleRecord(enrichedRecord);
      setCurrentPaymentRecord({
        amount,
        paymentMethod: chosenMethod,
        date: new Date()
      });
      
      setSelectedSale(null);
      setPayAmount('');
      setPaymentMethod(activePaymentMethods[0] || 'CASH');
      
      // Show Invoice
      setShowInvoice(true);
      toast.success('Due payment recorded successfully!');
    } catch (err: any) {
      const msg = err?.message || err?.data?.message || 'Failed to record payment.';
      console.warn('Pay Due failed:', msg);
      toast.error(msg);
    } finally {
      setIsPaying(false);
    }
  };

  return (
    <AppLayout>
      <div className="no-print w-full flex h-full flex-col overflow-hidden">
        <div className="flex-1 flex flex-col overflow-hidden">
          <header className="h-16 bg-white border-b flex items-center px-6">
            <h1 className="text-xl font-bold text-gray-800">Customer Dues Management</h1>
          </header>

          <main className="flex-1 overflow-y-auto p-6">
            <Card>
              <CardHeader>
                <CardTitle>Pending Dues</CardTitle>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <p>Loading dues...</p>
                ) : dues?.length === 0 ? (
                  <p className="text-gray-500">No pending dues found.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse">
                      <thead>
                        <tr className="bg-gray-100 text-left">
                          <th className="p-3 border-b font-semibold">Invoice No</th>
                          <th className="p-3 border-b font-semibold">Date</th>
                          <th className="p-3 border-b font-semibold">Customer</th>
                          <th className="p-3 border-b font-semibold">Phone</th>
                          <th className="p-3 border-b font-semibold text-right">Total Amount</th>
                          <th className="p-3 border-b font-semibold text-right">Paid</th>
                          <th className="p-3 border-b font-semibold text-right text-red-600">Due Balance</th>
                          <th className="p-3 border-b font-semibold text-center">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dues?.map((sale: any) => (
                          <tr key={sale.id} className="border-b hover:bg-gray-50">
                            <td className="p-3">{sale.invoiceNo || 'N/A'}</td>
                            <td className="p-3">{formatDateBD(sale.createdAt)}</td>
                            <td className="p-3">{sale.customer?.name || 'Walk-in Customer'}</td>
                            <td className="p-3">{sale.customer?.phone || '-'}</td>
                            <td className="p-3 text-right">৳ {Number(sale.netTotal || 0).toFixed(2)}</td>
                            <td className="p-3 text-right text-green-600">৳ {Number(sale.paid || 0).toFixed(2)}</td>
                            <td className="p-3 text-right text-red-600 font-bold">৳ {Number(sale.due || 0).toFixed(2)}</td>
                            <td className="p-3 text-center">
                              <button
                                onClick={() => {
                                  setSelectedSale(sale);
                                  setPayAmount(sale.due.toString());
                                  setPaymentMethod(activePaymentMethods[0] || 'CASH');
                                }}
                                className="px-3 py-1 bg-primary text-white rounded text-sm hover:bg-primary/90 shadow"
                              >
                                Pay Due
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </main>
        </div>
      </div>

      {/* Pay Due Modal */}
      {selectedSale && !showInvoice && (
        <div className="no-print fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <Card className="w-full max-w-md max-h-[90vh] overflow-y-auto">
            <CardHeader className="border-b pb-4">
              <CardTitle>Pay Due - {selectedSale.invoiceNo || 'N/A'}</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handlePayDue} className="space-y-4">
                <div>
                  <label className="text-sm font-medium text-gray-700 block mb-1">Customer</label>
                  <p className="font-semibold">{selectedSale.customer?.name || 'Walk-in Customer'}</p>
                </div>
                <div className="flex justify-between items-center bg-red-50 p-4 rounded-md border border-red-100">
                  <span className="font-semibold text-red-700">Current Due:</span>
                  <span className="font-bold text-red-700 text-xl">৳ {Number(selectedSale.due || 0).toFixed(2)}</span>
                </div>
                
                <div>
                  <label className="text-sm font-medium block mb-1">Payment Method</label>
                  <select 
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-medium"
                  >
                    {activePaymentMethods.map((pm: string) => (
                      <option key={pm} value={pm}>{pm}</option>
                    ))}
                  </select>
                </div>
                
                <div>
                  <label className="text-sm font-medium block mb-1">Payment Amount</label>
                  <Input 
                    type="number" 
                    required 
                    min="1" 
                    max={selectedSale.due} 
                    step="0.01"
                    value={payAmount} 
                    onChange={e => setPayAmount(e.target.value)} 
                    className="text-lg font-bold text-primary"
                  />
                </div>
                
                <div className="flex justify-end gap-3 pt-4 border-t mt-6">
                  <button 
                    type="button" 
                    onClick={() => setSelectedSale(null)} 
                    className="px-6 py-2 border rounded-md text-sm font-medium hover:bg-gray-100"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit" 
                    disabled={isPaying}
                    className="px-6 py-2 bg-primary text-white rounded-md text-sm font-bold shadow hover:bg-primary/90 cursor-pointer disabled:opacity-50"
                  >
                    {isPaying ? 'Processing...' : 'Confirm Payment'}
                  </button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Unified Payment Receipt / Invoice Modal */}
      {showInvoice && paidSaleRecord && (
        <SaleInvoiceModal
          invoiceData={paidSaleRecord}
          titlePrefix="Payment Receipt"
          autoDownload={false}
          onClose={() => setShowInvoice(false)}
        />
      )}
    </AppLayout>
  );
}