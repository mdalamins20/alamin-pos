'use client';

import { useState, useRef } from 'react';
import Sidebar from '../../components/Sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { useGetSalesQuery, useGetPurchasesQuery } from '../../store/apiSlice';
import { useReactToPrint } from 'react-to-print';

export default function InvoicesPage() {
  const [activeTab, setActiveTab] = useState<'sales' | 'purchases'>('sales');
  const [searchTerm, setSearchTerm] = useState('');
  
  const { data: sales, isLoading: isLoadingSales } = useGetSalesQuery({});
  const { data: purchases, isLoading: isLoadingPurchases } = useGetPurchasesQuery({});
  
  const [selectedSaleInvoice, setSelectedSaleInvoice] = useState<any>(null);
  const [selectedPurchaseInvoice, setSelectedPurchaseInvoice] = useState<any>(null);

  const printSaleRef = useRef(null);
  const handlePrintSale = useReactToPrint({
    contentRef: printSaleRef,
  });

  const handlePrintPurchase = () => {
    window.print();
  };

  const filteredSales = sales?.filter((s: any) => 
    s.invoiceNo?.toLowerCase().includes(searchTerm.toLowerCase()) || 
    s.customer?.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.customer?.phone?.includes(searchTerm)
  )?.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const filteredPurchases = purchases?.filter((p: any) => 
    p.id.toString().includes(searchTerm) || 
    p.supplier?.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.supplier?.phone?.includes(searchTerm)
  )?.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return (
    <div className="flex h-screen w-full bg-background">
      <div className="no-print w-full flex h-screen">
        <Sidebar />
        <div className="flex-1 p-8 overflow-y-auto">
          <div className="flex justify-between items-center mb-6">
            <h1 className="text-3xl font-bold text-foreground">Invoices Management</h1>
            <div className="w-72">
              <Input 
                placeholder="Search invoice no. or name..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          <Card>
            <CardHeader>
              <div className="flex space-x-4 border-b pb-2">
                <button 
                  className={`font-semibold pb-2 border-b-2 ${activeTab === 'sales' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`}
                  onClick={() => setActiveTab('sales')}
                >
                  Customer Invoices (Sales)
                </button>
                <button 
                  className={`font-semibold pb-2 border-b-2 ${activeTab === 'purchases' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`}
                  onClick={() => setActiveTab('purchases')}
                >
                  Supplier Invoices (Purchases)
                </button>
              </div>
            </CardHeader>
            <CardContent>
              {activeTab === 'sales' && (
                <div>
                  {isLoadingSales ? <p>Loading...</p> : (
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b bg-muted/50">
                          <th className="py-2 px-4">Date</th>
                          <th className="py-2 px-4">Invoice No</th>
                          <th className="py-2 px-4">Customer</th>
                          <th className="py-2 px-4 text-right">Net Total</th>
                          <th className="py-2 px-4 text-right">Paid</th>
                          <th className="py-2 px-4 text-right">Due</th>
                          <th className="py-2 px-4 text-center">Status</th>
                          <th className="py-2 px-4 text-center">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredSales?.map((s: any) => (
                          <tr key={s.id} className="border-b hover:bg-muted/30">
                            <td className="py-2 px-4">{new Date(s.createdAt).toLocaleDateString()}</td>
                            <td className="py-2 px-4 font-semibold text-primary">{s.invoiceNo || 'N/A'}</td>
                            <td className="py-2 px-4">{s.customer?.name || 'Walk-in Customer'}</td>
                            <td className="py-2 px-4 text-right font-semibold">৳ {s.netTotal.toFixed(2)}</td>
                            <td className="py-2 px-4 text-right text-green-600">৳ {s.paid.toFixed(2)}</td>
                            <td className="py-2 px-4 text-right text-red-600">৳ {s.due.toFixed(2)}</td>
                            <td className="py-2 px-4 text-center">
                              <span className={`px-2 py-1 text-xs rounded-full ${s.due > 0 ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}`}>
                                {s.due > 0 ? 'DUE' : 'COMPLETED'}
                              </span>
                            </td>
                            <td className="py-2 px-4 text-center">
                              <button 
                                onClick={() => setSelectedSaleInvoice(s)}
                                className="px-3 py-1 bg-secondary text-secondary-foreground rounded text-sm hover:bg-muted shadow-sm"
                              >
                                View Invoice
                              </button>
                            </td>
                          </tr>
                        ))}
                        {filteredSales?.length === 0 && (
                          <tr><td colSpan={8} className="text-center py-6 text-muted-foreground">No invoices found.</td></tr>
                        )}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {activeTab === 'purchases' && (
                <div>
                  {isLoadingPurchases ? <p>Loading...</p> : (
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b bg-muted/50">
                          <th className="py-2 px-4">Date</th>
                          <th className="py-2 px-4">Invoice No</th>
                          <th className="py-2 px-4">Supplier</th>
                          <th className="py-2 px-4 text-right">Total</th>
                          <th className="py-2 px-4 text-right">Paid</th>
                          <th className="py-2 px-4 text-right">Due</th>
                          <th className="py-2 px-4 text-center">Status</th>
                          <th className="py-2 px-4 text-center">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredPurchases?.map((p: any) => (
                          <tr key={p.id} className="border-b hover:bg-muted/30">
                            <td className="py-2 px-4">{new Date(p.createdAt).toLocaleDateString()}</td>
                            <td className="py-2 px-4 font-semibold text-primary">PURCHASE-#{p.id}</td>
                            <td className="py-2 px-4">{p.supplier?.name}</td>
                            <td className="py-2 px-4 text-right font-semibold">৳ {p.total.toFixed(2)}</td>
                            <td className="py-2 px-4 text-right text-green-600">৳ {p.paid.toFixed(2)}</td>
                            <td className="py-2 px-4 text-right text-red-600">৳ {p.due.toFixed(2)}</td>
                            <td className="py-2 px-4 text-center">
                              <span className={`px-2 py-1 text-xs rounded-full ${p.due > 0 ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}`}>
                                {p.due > 0 ? 'DUE' : 'COMPLETED'}
                              </span>
                            </td>
                            <td className="py-2 px-4 text-center">
                              <button 
                                onClick={() => setSelectedPurchaseInvoice(p)}
                                className="px-3 py-1 bg-secondary text-secondary-foreground rounded text-sm hover:bg-muted shadow-sm"
                              >
                                View Invoice
                              </button>
                            </td>
                          </tr>
                        ))}
                        {filteredPurchases?.length === 0 && (
                          <tr><td colSpan={8} className="text-center py-6 text-muted-foreground">No invoices found.</td></tr>
                        )}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Sale Invoice Modal (POS Style) */}
      {selectedSaleInvoice && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 no-print overflow-y-auto">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] flex flex-col">
            <div className="p-4 border-b flex justify-between items-center bg-gray-50 rounded-t-lg">
              <h2 className="text-xl font-bold">Customer Invoice</h2>
              <div className="space-x-2">
                <button onClick={handlePrintSale} className="px-4 py-2 bg-primary text-white rounded font-medium shadow">Print / PDF</button>
                <button onClick={() => setSelectedSaleInvoice(null)} className="px-4 py-2 border bg-white rounded font-medium">Close</button>
              </div>
            </div>
            
            <div className="p-8 overflow-y-auto bg-gray-200 flex justify-center">
              <div ref={printSaleRef} className="p-10 text-black bg-white shadow-md relative" style={{ width: '210mm', minHeight: '297mm', fontFamily: 'sans-serif' }}>
                {/* Header */}
                <div className="flex justify-between items-start mb-10 border-b-2 border-primary pb-6">
                  <div className="flex items-start gap-4">
                    {selectedSaleInvoice.shop?.logo && (
                      <img src={selectedSaleInvoice.shop.logo} alt="Shop Logo" className="max-w-[120px] max-h-[120px] object-contain" />
                    )}
                    <div>
                      <h2 className="text-4xl font-bold text-primary mb-2 uppercase tracking-wide">{selectedSaleInvoice.shop?.name || 'Al-Amin POS'}</h2>
                      <p className="text-gray-600">{selectedSaleInvoice.shop?.address || '123 Super Market, Dhaka, Bangladesh'}</p>
                      <p className="text-gray-600">Phone: {selectedSaleInvoice.shop?.phone || '+880 1234 56789'}</p>
                      {selectedSaleInvoice.shop?.phone2 && <p className="text-gray-600">Phone 2: {selectedSaleInvoice.shop.phone2}</p>}
                      <p className="text-gray-600">Email: contact@alaminpos.com</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <h1 className="text-4xl font-bold text-gray-300 uppercase tracking-widest mb-2">Invoice</h1>
                    <p className="text-sm font-bold text-gray-800 bg-gray-100 inline-block px-2 py-1 rounded mb-1">{selectedSaleInvoice.invoiceNo || 'INV-PENDING'}</p>
                    <p className="text-sm font-semibold text-gray-700">Date: {new Date(selectedSaleInvoice.createdAt).toLocaleDateString('en-GB')}</p>
                    <p className="text-sm font-semibold text-gray-700">Time: {new Date(selectedSaleInvoice.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: 'numeric', hour12: true })}</p>
                  </div>
                </div>

                {/* Customer Details */}
                <div className="mb-10 bg-gray-50 p-4 rounded-lg border border-gray-200">
                  <h3 className="text-lg font-bold text-primary border-b border-gray-300 pb-2 mb-3">Bill To:</h3>
                  {selectedSaleInvoice.customer ? (
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="font-semibold text-gray-800 text-lg">{selectedSaleInvoice.customer.name}</p>
                        <p className="text-gray-600 mt-1">
                          <span className="font-medium text-gray-700">Phone:</span> {selectedSaleInvoice.customer.phone}
                        </p>
                        {selectedSaleInvoice.customer.phone2 && (
                          <p className="text-gray-600">
                            <span className="font-medium text-gray-700">Alt Phone:</span> {selectedSaleInvoice.customer.phone2}
                          </p>
                        )}
                      </div>
                      <div>
                        {selectedSaleInvoice.customer.address ? (
                          <p className="text-gray-600">
                            <span className="font-medium text-gray-700 block mb-1">Address:</span> 
                            {selectedSaleInvoice.customer.address}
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
                    {selectedSaleInvoice.items?.map((item: any, index: number) => (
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
                      <span>৳ {selectedSaleInvoice.totalAmount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between mb-3 text-gray-700">
                      <span className="font-medium">Discount:</span>
                      <span className="text-red-500">- ৳ {selectedSaleInvoice.discount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between mb-3 text-gray-700">
                      <span className="font-medium">VAT:</span>
                      <span>+ ৳ {selectedSaleInvoice.vat.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between mt-4 pt-4 border-t border-gray-300">
                      <span className="font-bold text-xl text-gray-900">Net Total:</span>
                      <span className="font-bold text-xl text-primary">৳ {selectedSaleInvoice.netTotal.toFixed(2)}</span>
                    </div>
                    
                    <div className="flex justify-between mt-2 text-green-700">
                      <span className="font-semibold">Total Paid Amount:</span>
                      <span className="font-bold">৳ {selectedSaleInvoice.paid.toFixed(2)}</span>
                    </div>
                    
                    {selectedSaleInvoice.due > 0 && (
                      <div className="flex justify-between mt-2 text-red-600 border-b border-red-200 pb-2 mb-4">
                        <span className="font-bold text-lg">Due Amount:</span>
                        <span className="font-bold text-lg">৳ {selectedSaleInvoice.due.toFixed(2)}</span>
                      </div>
                    )}

                    {selectedSaleInvoice.payments && selectedSaleInvoice.payments.length > 0 && (
                      <div className="mt-4">
                        <h4 className="font-bold text-gray-800 mb-2 border-b border-gray-200 pb-1">Payment History</h4>
                        <table className="w-full text-sm">
                          <tbody>
                            {selectedSaleInvoice.payments.map((pm: any) => (
                              <tr key={pm.id} className="border-b border-gray-100 last:border-0">
                                <td className="py-1 text-gray-600">{new Date(pm.createdAt).toLocaleString()}</td>
                                <td className="py-1 text-gray-600">{pm.paymentMethod}</td>
                                <td className="py-1 text-right font-semibold text-green-600">৳ {pm.amount.toFixed(2)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    <div className="flex justify-between mt-4 text-sm text-gray-600 border-t border-gray-300 pt-3">
                      <span className="font-medium">Seller:</span>
                      <span className="font-bold">{selectedSaleInvoice.seller?.name || 'Unknown'}</span>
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

      {/* Purchase Invoice Modal */}
      {selectedPurchaseInvoice && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 no-print overflow-y-auto">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] flex flex-col">
            <div className="p-4 border-b flex justify-between items-center bg-gray-50 rounded-t-lg">
              <h2 className="text-xl font-bold">Supplier Invoice</h2>
              <div className="space-x-2">
                <button onClick={handlePrintPurchase} className="px-4 py-2 bg-primary text-primary-foreground rounded font-medium shadow">Print / PDF</button>
                <button onClick={() => setSelectedPurchaseInvoice(null)} className="px-4 py-2 border bg-white rounded font-medium">Close</button>
              </div>
            </div>
            
            <div className="p-8 overflow-y-auto text-black" id="print-section">
              <div className="text-center mb-8">
                <h1 className="text-2xl font-bold">AL-AMIN POS</h1>
                <p className="text-gray-500">SUPPLIER PURCHASE INVOICE</p>
              </div>
              
              <div className="flex justify-between mb-8 pb-4 border-b">
                <div>
                  <p className="text-sm text-gray-500">Supplier / Vendor:</p>
                  <p className="font-bold text-lg">{selectedPurchaseInvoice.supplier?.name}</p>
                  {selectedPurchaseInvoice.supplier?.phone && <p className="text-sm text-gray-600">Phone: {selectedPurchaseInvoice.supplier.phone}</p>}
                  {selectedPurchaseInvoice.supplier?.address && <p className="text-sm text-gray-600">Address: {selectedPurchaseInvoice.supplier.address}</p>}
                </div>
                <div className="text-right">
                  <p className="text-sm text-gray-500">Invoice ID:</p>
                  <p className="font-bold text-lg">PURCHASE-#{selectedPurchaseInvoice.id}</p>
                  <p className="text-sm text-gray-600">Date: {new Date(selectedPurchaseInvoice.createdAt).toLocaleDateString()}</p>
                  <p className="text-sm text-gray-600">Time: {new Date(selectedPurchaseInvoice.createdAt).toLocaleTimeString()}</p>
                </div>
              </div>

              <div className="mb-8">
                <h3 className="font-bold text-lg border-b pb-2 mb-4">Purchased Items</h3>
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="p-2 border-b">#</th>
                      <th className="p-2 border-b">Item Name</th>
                      <th className="p-2 border-b text-center">Qty</th>
                      <th className="p-2 border-b text-right">Unit Price</th>
                      <th className="p-2 border-b text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedPurchaseInvoice.items?.map((item: any, idx: number) => (
                      <tr key={item.id} className="border-b">
                        <td className="p-2">{idx + 1}</td>
                        <td className="p-2 font-medium">{item.product?.name}</td>
                        <td className="p-2 text-center">{item.quantity}</td>
                        <td className="p-2 text-right">৳ {item.unitPrice.toFixed(2)}</td>
                        <td className="p-2 text-right font-semibold">৳ {item.total.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {selectedPurchaseInvoice.payments && selectedPurchaseInvoice.payments.length > 0 && (
                <div className="mb-8">
                  <h3 className="font-bold text-lg border-b pb-2 mb-4">Payment History</h3>
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="bg-gray-50">
                        <th className="p-2 border-b">Date & Time</th>
                        <th className="p-2 border-b">Method</th>
                        <th className="p-2 border-b text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedPurchaseInvoice.payments?.map((payment: any) => (
                        <tr key={payment.id} className="border-b border-dashed">
                          <td className="p-2">{new Date(payment.createdAt).toLocaleString()}</td>
                          <td className="p-2">{payment.paymentMethod}</td>
                          <td className="p-2 text-right text-green-600 font-medium">৳ {payment.amount.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              
              <div className="bg-gray-50 p-4 rounded-lg flex flex-col items-end">
                <div className="w-[300px]">
                  <div className="flex justify-between mb-2">
                    <span className="text-gray-600">Purchase Total:</span>
                    <span className="font-semibold text-lg">৳ {selectedPurchaseInvoice.total.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between mb-2 border-b border-gray-200 pb-2">
                    <span className="text-gray-600">Total Paid:</span>
                    <span className="font-semibold text-green-600 text-lg">৳ {selectedPurchaseInvoice.paid.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between pt-2">
                    <span className="font-bold text-xl">Remaining Due:</span>
                    <span className="font-bold text-xl text-red-600">৳ {selectedPurchaseInvoice.due.toFixed(2)}</span>
                  </div>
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
