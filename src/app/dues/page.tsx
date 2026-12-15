'use client';
import AppLayout from '@/components/AppLayout';

import { useState, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../../store';
import { useGetDuesQuery, usePayDueMutation, useGetShopsQuery, useGetPaymentMethodsQuery } from '../../store/apiSlice';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { getImageUrl, formatDateBD, formatDateTimeBD, matchesSelectedShops } from '../../lib/utils';
import { downloadInvoicePDF } from '../../utils/pdfGenerator';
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

  const handlePrint = () => {
    downloadInvoicePDF('print-section', paidSaleRecord?.invoiceNo || 'Receipt');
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

      {/* Invoice Modal */}
      {showInvoice && paidSaleRecord && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] flex flex-col">
            <div className="no-print p-4 border-b flex justify-between items-center bg-gray-50 rounded-t-lg">
              <h2 className="text-xl font-bold">Payment Receipt</h2>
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
                  onClick={() => setShowInvoice(false)} 
                  className="px-4 py-2 border border-gray-300 bg-white hover:bg-gray-100 text-gray-700 rounded-lg font-medium text-sm cursor-pointer whitespace-nowrap transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
            
            <div className="p-8 overflow-y-auto bg-gray-200 flex justify-center">
              <div id="print-section" className="p-10 text-black bg-white shadow-md relative flex flex-col" style={{ width: '210mm', minHeight: '297mm', fontFamily: 'sans-serif' }}>
                {/* Header */}
                <div className="flex justify-between items-start mb-6">
                  <div className="flex flex-col items-start gap-2">
                    {(paidSaleRecord?.shop?.logo || shops?.[0]?.logo) && (
                      <img 
                        src={getImageUrl(paidSaleRecord?.shop?.logo || shops?.[0]?.logo)} 
                        alt="Shop Logo" 
                        className="w-24 h-24 rounded border-2 border-primary object-contain p-1" 
                      />
                    )}
                    <h2 className="text-3xl font-bold text-primary uppercase tracking-wide">
                      {paidSaleRecord?.shop?.name || shops?.[0]?.name || 'My Showroom'}
                    </h2>
                  </div>
                  <div className="text-right text-sm text-gray-800 flex flex-col items-end">
                    <p className="whitespace-pre-line">
                      {paidSaleRecord?.shop?.address || shops?.[0]?.address || ''}
                    </p>
                    {(paidSaleRecord?.shop?.phone || shops?.[0]?.phone) && (
                      <p className="font-bold text-primary mt-1">
                        Phone: {paidSaleRecord?.shop?.phone || shops?.[0]?.phone}
                      </p>
                    )}
                    {(paidSaleRecord?.shop?.phone2 || shops?.[0]?.phone2) && (
                      <p className="font-bold">
                        Phone 2: {paidSaleRecord?.shop?.phone2 || shops?.[0]?.phone2}
                      </p>
                    )}
                    {(paidSaleRecord?.shop?.email || shops?.[0]?.email) && (
                      <p>Email: {paidSaleRecord?.shop?.email || shops?.[0]?.email}</p>
                    )}
                  </div>
                </div>

                {/* Title Bar */}
                <div className="flex justify-end mb-8 relative">
                  <div className="absolute right-0 top-0 bottom-0 w-2/3 bg-primary/10 -z-10 rounded-l-full" style={{ transform: 'skewX(-20deg)', transformOrigin: 'top right' }}></div>
                  <div className="absolute right-0 top-0 bottom-0 w-1/2 bg-primary/10 -z-10"></div>
                  
                  <div className="py-2 pr-4 pl-12">
                    <h1 className="text-3xl font-bold text-primary">Invoice {paidSaleRecord.invoiceNo || 'INV-PENDING'}</h1>
                  </div>
                </div>

                {/* Customer Details */}
                <div className="mb-6 text-sm text-gray-800 border-l-4 border-primary pl-4">
                  <h3 className="text-lg font-bold text-gray-700 mb-2">Bill To:</h3>
                  {paidSaleRecord.customer ? (
                    <>
                      <p className="font-bold text-lg">{paidSaleRecord.customer.name}</p>
                      {paidSaleRecord.customer.address && <p>{paidSaleRecord.customer.address}</p>}
                      <p>Phone: {paidSaleRecord.customer.phone}</p>
                      {paidSaleRecord.customer.phone2 && <p>Alt Phone: {paidSaleRecord.customer.phone2}</p>}
                    </>
                  ) : (
                    <p className="font-bold text-lg">Walk-in Customer</p>
                  )}
                </div>

                {/* Meta Row */}
                <div className="flex mb-8 text-sm text-gray-800 bg-gray-50 p-4 rounded border border-gray-200">
                  <div className="w-1/4">
                    <p className="font-bold mb-1 text-gray-600">Invoice Date</p>
                    <p>{new Date(paidSaleRecord.createdAt).toLocaleDateString('en-GB')}</p>
                  </div>
                  <div className="w-1/4">
                    <p className="font-bold mb-1 text-gray-600">Time</p>
                    <p>{new Date(paidSaleRecord.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: 'numeric', hour12: true })}</p>
                  </div>
                  <div className="w-1/4">
                    <p className="font-bold mb-1 text-gray-600">Source</p>
                    <p>{paidSaleRecord.invoiceNo || '-'}</p>
                  </div>
                  <div className="w-1/4">
                    <p className="font-bold mb-1 text-gray-600">Salesperson:</p>
                    <p>{paidSaleRecord?.sellerName || paidSaleRecord?.seller?.name || 'Administrator'}</p>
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
                    {paidSaleRecord.items?.map((item: any, index: number) => (
                      <tr key={item.id || index} className="border-b border-gray-200 hover:bg-gray-50">
                        <td className="py-3 px-4 text-gray-700 text-center">{index + 1}</td>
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
                    <p className="mb-4">Payment Communication: <span className="font-bold">{paidSaleRecord.invoiceNo}</span></p>
                    
                    {paidSaleRecord.payments && paidSaleRecord.payments.length > 0 && (
                      <div className="mt-4 mb-4">
                        <h4 className="font-bold text-gray-800 mb-2 border-b border-gray-200 pb-1">Payment History</h4>
                        <table className="w-full text-sm">
                          <tbody>
                            {paidSaleRecord.payments.map((pm: any, index: number) => (
                              <tr key={pm.id || index} className="border-b border-gray-100 last:border-0">
                                <td className="py-1 text-gray-600">{pm.date || pm.createdAt ? new Date(pm.date || pm.createdAt).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB')}</td>
                                <td className="py-1 text-gray-600">{pm.paymentMethod}</td>
                                <td className="py-1 text-right font-semibold text-green-600">৳ {Number(pm.amount || 0).toFixed(2)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Right Totals */}
                  <div className="w-[45%]">
                    <div className="flex justify-between py-2 bg-gray-50 px-2 border-b border-white">
                      <span>Subtotal</span>
                      <span>৳ {Number(paidSaleRecord.totalAmount || 0).toFixed(2)}</span>
                    </div>
                    {paidSaleRecord.discount > 0 && (
                      <div className="flex justify-between py-2 px-2 border-b border-white">
                        <span>Discount</span>
                        <span className="text-red-500">- ৳ {Number(paidSaleRecord.discount || 0).toFixed(2)}</span>
                      </div>
                    )}
                    {Number(paidSaleRecord.loyaltyDiscount || 0) > 0 && (
                      <div className="flex justify-between py-2 px-2 border-b border-white">
                        <span>Loyalty Redeem ({paidSaleRecord.loyaltyPointsUsed || 0} pts)</span>
                        <span className="text-red-500">- ৳ {Number(paidSaleRecord.loyaltyDiscount || 0).toFixed(2)}</span>
                      </div>
                    )}
                    {paidSaleRecord.vat > 0 && (
                      <div className="flex justify-between py-2 px-2 border-b border-white">
                        <span>VAT {paidSaleRecord.vatPercent > 0 ? `(${paidSaleRecord.vatPercent}%)` : ''}</span>
                        <span>+ ৳ {Number(paidSaleRecord.vat || 0).toFixed(2)}</span>
                      </div>
                    )}
                    {Number(paidSaleRecord.deliveryCharge || 0) > 0 && (
                      <div className="flex justify-between py-2 px-2 border-b border-white">
                        <span>Delivery Charge</span>
                        <span>+ ৳ {Number(paidSaleRecord.deliveryCharge || 0).toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between py-2 px-2 text-primary font-bold border-b border-gray-300 text-lg mt-2">
                      <span>Net Total</span>
                      <span>৳ {Number(paidSaleRecord.netTotal || 0).toFixed(2)}</span>
                    </div>
                    
                    <div className="flex justify-between py-2 px-2 border-b border-gray-300 text-green-700">
                      <span className="font-semibold">Previously Paid</span>
                      <span className="font-bold">৳ {Math.max(0, Number(paidSaleRecord.paid || 0) - Number(paidSaleRecord.lastPaymentAmount || 0)).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-2 px-2 border-b border-gray-300 text-red-600">
                      <span className="font-semibold">Previous Due</span>
                      <span className="font-bold">৳ {(Number(paidSaleRecord.due || 0) + Number(paidSaleRecord.lastPaymentAmount || 0)).toFixed(2)}</span>
                    </div>

                    <div className="bg-green-50 p-3 mt-3 border border-green-200 rounded">
                      <h4 className="text-xs font-bold text-green-800 mb-2 uppercase">New Due Payment</h4>
                      <div className="flex justify-between text-sm mb-1 text-gray-700">
                        <span>Payment Method:</span>
                        <span className="font-bold uppercase text-primary">{paidSaleRecord.lastPaymentMethod || currentPaymentRecord?.paymentMethod || "Cash"}</span>
                      </div>
                      <div className="flex justify-between text-sm mb-2 text-gray-700">
                        <span>Date &amp; Time:</span>
                        <span>{formatDateTimeBD(paidSaleRecord.lastPaymentDate || new Date())}</span>
                      </div>
                      <div className="flex justify-between border-t border-green-200 pt-2 text-green-700">
                        <span className="font-bold">Amount Paid Today</span>
                        <span className="font-bold text-lg">৳ {Number(paidSaleRecord.lastPaymentAmount || currentPaymentRecord?.amount || 0).toFixed(2)}</span>
                      </div>
                    </div>

                    {paidSaleRecord.due > 0 ? (
                      <div className="flex justify-between py-2 px-2 font-bold text-red-600 bg-red-50 p-3 mt-3 rounded border border-red-200 text-lg">
                        <span>Remaining Due</span>
                        <span>৳ {Number(paidSaleRecord.due || 0).toFixed(2)}</span>
                      </div>
                    ) : (
                      <div className="flex justify-between py-2 px-2 font-bold text-green-600 bg-green-50 p-3 mt-3 rounded border border-green-200 text-lg">
                        <span>Remaining Due</span>
                        <span>৳ 0.00</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer terms */}
                <div className="mt-auto pt-8 border-t-2 border-gray-200 text-xs text-gray-800 pb-2">
                  <h4 className="font-bold text-gray-800 mb-2 uppercase text-sm tracking-wider">Terms & Conditions</h4>
                  <ul className="list-disc list-inside space-y-1 text-gray-600">
                    <li>Goods sold are not returnable without a valid receipt.</li>
                    <li>Warranty claims (if applicable) must be accompanied by the original invoice.</li>
                    <li>Please check your items carefully before leaving the premises.</li>
                    <li>Thank you for choosing {paidSaleRecord?.shop?.name || shops?.[0]?.name || 'My Showroom'}! We appreciate your business.</li>
                  </ul>
                  <p className="text-center text-xs text-gray-400 mt-6">Powered by Al-amin POS</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Print styles injected directly to apply only when printing */}
      <style dangerouslySetInnerHTML={{__html: `
        @media print {
          body * {
            visibility: hidden;
          }
          #print-section, #print-section * {
            visibility: visible;
          }
          #print-section {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            padding: 20px;
          }
          .no-print {
            display: none !important;
          }
        }
      `}} />
    </AppLayout>
  );
}