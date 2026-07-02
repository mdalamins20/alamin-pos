'use client';

import { useState, useRef } from 'react';
import Sidebar from '../../components/Sidebar';
import { useGetDuesQuery, usePayDueMutation } from '../../store/apiSlice';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';

export default function DuesPage() {
  const { data: dues, isLoading } = useGetDuesQuery({});
  const [payDue] = usePayDueMutation();
  
  const [selectedSale, setSelectedSale] = useState<any>(null);
  const [payAmount, setPayAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<string>('Cash');
  
  // For Invoice Print
  const [showInvoice, setShowInvoice] = useState(false);
  const [paidSaleRecord, setPaidSaleRecord] = useState<any>(null);
  const [currentPaymentRecord, setCurrentPaymentRecord] = useState<any>(null);

  const handlePayDue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSale || !payAmount) return;
    
    const amount = parseFloat(payAmount);
    if (amount <= 0 || amount > selectedSale.due) {
      alert('Invalid amount! Must be greater than 0 and less than or equal to the due balance.');
      return;
    }

    try {
      const result = await payDue({ id: selectedSale.id, amount, paymentMethod }).unwrap();
      
      // result should be the updated sale object from the backend
      setPaidSaleRecord(result);
      setCurrentPaymentRecord({
        amount,
        paymentMethod,
        date: new Date()
      });
      
      setSelectedSale(null);
      setPayAmount('');
      setPaymentMethod('Cash');
      
      // Show Invoice
      setShowInvoice(true);
    } catch (err) {
      console.error(err);
      alert('Failed to record payment.');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="flex h-screen bg-gray-50">
      <div className="no-print w-full flex h-screen">
        <Sidebar />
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
                            <td className="p-3">{new Date(sale.createdAt).toLocaleDateString()}</td>
                            <td className="p-3">{sale.customer?.name || 'Walk-in Customer'}</td>
                            <td className="p-3">{sale.customer?.phone || '-'}</td>
                            <td className="p-3 text-right">৳ {sale.netTotal.toFixed(2)}</td>
                            <td className="p-3 text-right text-green-600">৳ {sale.paid.toFixed(2)}</td>
                            <td className="p-3 text-right text-red-600 font-bold">৳ {sale.due.toFixed(2)}</td>
                            <td className="p-3 text-center">
                              <button
                                onClick={() => {
                                  setSelectedSale(sale);
                                  setPayAmount(sale.due.toString());
                                  setPaymentMethod('Cash');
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
          <Card className="w-full max-w-md">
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
                  <span className="font-bold text-red-700 text-xl">৳ {selectedSale.due.toFixed(2)}</span>
                </div>
                
                <div>
                  <label className="text-sm font-medium block mb-1">Payment Method</label>
                  <select 
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                    <option value="Mobile Banking">Mobile Banking</option>
                    <option value="Bank Transfer">Bank Transfer</option>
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
                    className="px-6 py-2 bg-primary text-white rounded-md text-sm font-bold shadow hover:bg-primary/90"
                  >
                    Confirm Payment
                  </button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Invoice Modal */}
      {showInvoice && paidSaleRecord && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 no-print overflow-y-auto">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] flex flex-col">
            <div className="p-4 border-b flex justify-between items-center bg-gray-50 rounded-t-lg">
              <h2 className="text-xl font-bold">Payment Receipt</h2>
              <div className="space-x-2">
                <button onClick={handlePrint} className="px-4 py-2 bg-primary text-white rounded font-medium shadow">Print Receipt</button>
                <button onClick={() => setShowInvoice(false)} className="px-4 py-2 border bg-white rounded font-medium">Close</button>
              </div>
            </div>
            
            <div className="p-8 overflow-y-auto bg-gray-200 flex justify-center">
              <div id="print-section" className="p-10 text-black bg-white shadow-md relative" style={{ width: '210mm', minHeight: '297mm', fontFamily: 'sans-serif' }}>
                {/* Header */}
                <div className="flex justify-between items-start mb-10 border-b-2 border-primary pb-6">
                  <div className="flex items-start gap-4">
                    {paidSaleRecord.shop?.logo && (
                      <img src={paidSaleRecord.shop.logo} alt="Shop Logo" className="max-w-[120px] max-h-[120px] object-contain" />
                    )}
                    <div>
                      <h2 className="text-4xl font-bold text-primary mb-2 uppercase tracking-wide">{paidSaleRecord.shop?.name || 'Al-Amin POS'}</h2>
                      <p className="text-gray-600">{paidSaleRecord.shop?.address || '123 Super Market, Dhaka, Bangladesh'}</p>
                      <p className="text-gray-600">Phone: {paidSaleRecord.shop?.phone || '+880 1234 56789'}</p>
                      {paidSaleRecord.shop?.phone2 && <p className="text-gray-600">Phone 2: {paidSaleRecord.shop.phone2}</p>}
                      <p className="text-gray-600">Email: contact@alaminpos.com</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <h1 className="text-4xl font-bold text-gray-300 uppercase tracking-widest mb-2">Invoice</h1>
                    <p className="text-sm font-bold text-gray-800 bg-gray-100 inline-block px-2 py-1 rounded mb-1">{paidSaleRecord.invoiceNo || 'INV-PENDING'}</p>
                    <p className="text-sm font-semibold text-gray-700">Date: {new Date(paidSaleRecord.createdAt).toLocaleDateString('en-GB')}</p>
                    <p className="text-sm font-semibold text-gray-700">Time: {new Date(paidSaleRecord.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: 'numeric', hour12: true })}</p>
                  </div>
                </div>

                {/* Customer Details */}
                <div className="mb-10 bg-gray-50 p-4 rounded-lg border border-gray-200">
                  <h3 className="text-lg font-bold text-primary border-b border-gray-300 pb-2 mb-3">Bill To:</h3>
                  {paidSaleRecord.customer ? (
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="font-semibold text-gray-800 text-lg">{paidSaleRecord.customer.name}</p>
                        <p className="text-gray-600 mt-1">
                          <span className="font-medium text-gray-700">Phone:</span> {paidSaleRecord.customer.phone}
                        </p>
                        {paidSaleRecord.customer.phone2 && (
                          <p className="text-gray-600">
                            <span className="font-medium text-gray-700">Alt Phone:</span> {paidSaleRecord.customer.phone2}
                          </p>
                        )}
                      </div>
                      <div>
                        {paidSaleRecord.customer.address ? (
                          <p className="text-gray-600">
                            <span className="font-medium text-gray-700 block mb-1">Address:</span> 
                            {paidSaleRecord.customer.address}
                          </p>
                        ) : (
                          <p className="text-gray-500 italic">No address provided</p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="font-semibold text-gray-800 text-lg">Walk-in Customer</p>
                  )}
                </div>

                {/* Items Table */}
                <table className="w-full mb-10 text-left border-collapse">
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
                      <tr key={item.id} className="border-b border-gray-200 hover:bg-gray-50">
                        <td className="py-3 px-4 text-gray-700 text-center">{index + 1}</td>
                        <td className="py-3 px-4 font-medium text-gray-800">{item.customName || item.product?.name}</td>
                        <td className="py-3 px-4 text-gray-700 text-center">{item.quantity}</td>
                        <td className="py-3 px-4 text-gray-700 text-right">৳ {item.unitPrice.toFixed(2)}</td>
                        <td className="py-3 px-4 text-gray-800 font-semibold text-right">৳ {item.total.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Totals Section */}
                <div className="flex justify-end mb-16">
                  <div className="w-[60%] bg-gray-50 p-6 rounded-lg border border-gray-200">
                    <div className="flex justify-between mb-3 text-gray-700">
                      <span className="font-medium">Subtotal:</span>
                      <span>৳ {paidSaleRecord.totalAmount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between mb-3 text-gray-700">
                      <span className="font-medium">Discount:</span>
                      <span className="text-red-500">- ৳ {paidSaleRecord.discount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between mb-3 text-gray-700">
                      <span className="font-medium">VAT:</span>
                      <span>+ ৳ {paidSaleRecord.vat.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between mt-4 pt-4 border-t border-gray-300">
                      <span className="font-bold text-xl text-gray-900">Net Total:</span>
                      <span className="font-bold text-xl text-primary">৳ {paidSaleRecord.netTotal.toFixed(2)}</span>
                    </div>
                    
                    {/* Previous Total Paid before this transaction, calculated by subtracting current payment from new total paid */}
                    <div className="flex justify-between mt-2 text-green-700">
                      <span className="font-semibold">Previously Paid Amount:</span>
                      <span className="font-bold">৳ {Math.max(0, paidSaleRecord.paid - currentPaymentRecord.amount).toFixed(2)}</span>
                    </div>
                    
                    <div className="flex justify-between mt-2 text-red-600 border-b border-red-200 pb-2 mb-4">
                      <span className="font-bold text-lg">Previous Due Amount:</span>
                      <span className="font-bold text-lg">৳ {(paidSaleRecord.due + currentPaymentRecord.amount).toFixed(2)}</span>
                    </div>

                    {/* New Payment Details */}
                    <div className="bg-green-50 p-3 border border-green-200 rounded mb-4">
                      <h4 className="font-bold text-green-800 mb-2 border-b border-green-200 pb-1">NEW DUE PAYMENT</h4>
                      <div className="flex justify-between text-sm text-gray-800 mb-1">
                        <span>Payment Method:</span>
                        <span className="font-bold uppercase">{currentPaymentRecord.paymentMethod}</span>
                      </div>
                      <div className="flex justify-between text-sm text-gray-800 mb-1">
                        <span>Date & Time:</span>
                        <span className="font-semibold">{currentPaymentRecord.date.toLocaleString('en-US')}</span>
                      </div>
                      <div className="flex justify-between text-base font-bold text-green-700 mt-2 border-t border-green-200 pt-1">
                        <span>Amount Paid Today:</span>
                        <span>৳ {currentPaymentRecord.amount.toFixed(2)}</span>
                      </div>
                    </div>

                    <div className="flex justify-between mt-2 text-red-600 bg-red-50 p-2 rounded">
                      <span className="font-bold text-lg">Remaining Due:</span>
                      <span className="font-bold text-lg">৳ {paidSaleRecord.due.toFixed(2)}</span>
                    </div>

                    <div className="flex justify-between mt-4 text-sm text-gray-600 border-t border-gray-300 pt-3">
                      <span className="font-medium">Seller:</span>
                      <span className="font-bold">{paidSaleRecord.seller?.name || 'Unknown'}</span>
                    </div>
                  </div>
                </div>

                {/* Footer & Policies */}
                <div className="absolute bottom-10 left-10 right-10 pt-8 border-t-2 border-gray-200">
                  <h4 className="font-bold text-gray-800 mb-2 uppercase text-sm tracking-wider">Terms & Conditions</h4>
                  <ul className="list-disc list-inside text-xs text-gray-600 space-y-1">
                    <li>Goods sold are not returnable without a valid receipt.</li>
                    <li>Warranty claims (if applicable) must be accompanied by the original invoice.</li>
                    <li>Please check your items carefully before leaving the premises.</li>
                    <li>Thank you for choosing Al-Amin POS! We appreciate your business.</li>
                  </ul>
                  <p className="text-center text-xs text-gray-400 mt-6">Powered by Antigravity IDE</p>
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
    </div>
  );
}
