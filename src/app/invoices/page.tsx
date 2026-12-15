'use client';
import AppLayout from '@/components/AppLayout';

import { useState, useRef } from 'react';
import { useSelector } from 'react-redux';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { ConfirmModal } from '../../components/ui/confirm-modal';
import { Pagination } from '../../components/ui/pagination';
import { SaleInvoiceModal } from '../../components/SaleInvoiceModal';
import { RootState } from '../../store';
import { getImageUrl, formatDateBD, formatDateTimeBD, matchesSelectedShops } from '../../lib/utils';
import { canPerform } from '../../lib/permissions';
import {
  useGetSalesQuery,
  useGetPurchasesQuery,
  useGetProductsQuery,
  useGetShopsQuery,
  useGetAuthProfileQuery,
  useReturnSaleMutation,
} from '../../store/apiSlice';
import { downloadInvoicePDF } from '../../utils/pdfGenerator';
import toast from 'react-hot-toast';

function numberToWords(num: number): string {
  if (num === 0) return 'Zero';
  const a = ['','One ','Two ','Three ','Four ', 'Five ','Six ','Seven ','Eight ','Nine ','Ten ','Eleven ','Twelve ','Thirteen ','Fourteen ','Fifteen ','Sixteen ','Seventeen ','Eighteen ','Nineteen '];
  const b = ['', '', 'Twenty','Thirty','Forty','Fifty', 'Sixty','Seventy','Eighty','Ninety'];
  
  const inWords = (n: number): string => {
    if (n < 20) return a[n];
    if (n < 100) return b[Math.floor(n / 10)] + (n % 10 !== 0 ? '-' + a[n % 10] : ' ');
    if (n < 1000) return a[Math.floor(n / 100)] + 'Hundred ' + (n % 100 !== 0 ? 'and ' + inWords(n % 100) : '');
    if (n < 100000) return inWords(Math.floor(n / 1000)) + 'Thousand ' + (n % 1000 !== 0 ? inWords(n % 1000) : '');
    if (n < 10000000) return inWords(Math.floor(n / 100000)) + 'Lakh ' + (n % 100000 !== 0 ? inWords(n % 100000) : '');
    return inWords(Math.floor(n / 10000000)) + 'Crore ' + (n % 10000000 !== 0 ? inWords(n % 10000000) : '');
  };
  return inWords(Math.floor(num)).trim() + ' Taka';
}

export default function InvoicesPage() {
  const [activeTab, setActiveTab] = useState<'sales' | 'purchases'>('sales');
  const [searchTerm, setSearchTerm] = useState('');
  const [salesPage, setSalesPage] = useState(1);
  const [purchasesPage, setPurchasesPage] = useState(1);
  const PAGE_SIZE = 20;

  const { data: sales, isLoading: isLoadingSales } = useGetSalesQuery({});
  const { data: purchases, isLoading: isLoadingPurchases } = useGetPurchasesQuery({});
  const { data: products = [] } = useGetProductsQuery({});
  const { data: shops = [] } = useGetShopsQuery({});
  const { data: profile } = useGetAuthProfileQuery({});
  const selectedShops = useSelector((state: RootState) => state.pos.selectedShops);
  const [returnSale] = useReturnSaleMutation();

  const [selectedSaleInvoice, setSelectedSaleInvoice] = useState<any>(null);
  const [selectedPurchaseInvoice, setSelectedPurchaseInvoice] = useState<any>(null);
  const [saleToReturn, setSaleToReturn] = useState<any>(null);
  const [isReturning, setIsReturning] = useState(false);

  const canReturnSale = canPerform(profile, 'Sales Orders', 'delete') || canPerform(profile, 'POS', 'delete');

  const handleConfirmReturn = async () => {
    if (!saleToReturn) return;
    setIsReturning(true);
    try {
      await returnSale({ id: saleToReturn.id, reason: 'Cancelled / Returned by Showroom' }).unwrap();
      toast.success(`Invoice ${saleToReturn.invoiceNo} returned! Stock & customer due restored.`);
      if (selectedSaleInvoice?.id === saleToReturn.id) {
        setSelectedSaleInvoice(null);
      }
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || 'Failed to return invoice.');
    } finally {
      setIsReturning(false);
      setSaleToReturn(null);
    }
  };

  const printSaleRef = useRef(null);
  const handlePrintSale = () => {
    downloadInvoicePDF('invoice-print-section', selectedSaleInvoice?.invoiceNo || 'Invoice');
  };

  const handlePrintPurchase = () => {
    window.print();
  };

  const filteredSales = sales?.filter((s: any) => 
    matchesSelectedShops(s.shopId, selectedShops, shops.length) &&
    (s.invoiceNo?.toLowerCase().includes(searchTerm.toLowerCase()) || 
    s.customer?.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.customer?.phone?.includes(searchTerm))
  )?.sort((a: any, b: any) => (new Date(b.createdAt || 0).getTime() || 0) - (new Date(a.createdAt || 0).getTime() || 0));

  const filteredPurchases = purchases?.filter((p: any) => 
    matchesSelectedShops(p.shopId, selectedShops, shops.length) &&
    (p.id.toString().includes(searchTerm) || 
    p.supplier?.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.supplier?.phone?.includes(searchTerm))
  )?.sort((a: any, b: any) => (new Date(b.createdAt || 0).getTime() || 0) - (new Date(a.createdAt || 0).getTime() || 0));

  return (
    <AppLayout>
      <div className="no-print w-full flex h-full">
        <div className="flex-1 p-4 sm:p-8 overflow-y-auto">
          <div className="flex justify-between items-center mb-6">
            <h1 className="text-3xl font-bold text-foreground">Invoices Management</h1>
            <div className="w-72">
              <Input 
                placeholder="Search invoice no. or name..." 
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setSalesPage(1);
                  setPurchasesPage(1);
                }}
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
                    <>
                    <div className="overflow-x-auto">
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
                        {(filteredSales || [])
                          .slice((salesPage - 1) * PAGE_SIZE, salesPage * PAGE_SIZE)
                          .map((s: any) => (
                          <tr key={s.id} className="border-b hover:bg-muted/30">
                            <td className="py-2 px-4 whitespace-nowrap">{formatDateBD(s.createdAt)}</td>
                            <td className="py-2 px-4 font-semibold text-primary whitespace-nowrap">{s.invoiceNo || 'N/A'}</td>
                            <td className="py-2 px-4">{s.customer?.name || 'Walk-in Customer'}</td>
                            <td className="py-2 px-4 text-right font-semibold whitespace-nowrap">৳ {Number(s.netTotal || 0).toFixed(2)}</td>
                            <td className="py-2 px-4 text-right text-green-600 whitespace-nowrap">৳ {Number(s.paid || 0).toFixed(2)}</td>
                            <td className="py-2 px-4 text-right text-red-600 whitespace-nowrap">৳ {Number(s.due || 0).toFixed(2)}</td>
                            <td className="py-2 px-4 text-center">
                              <span className={`px-2 py-1 text-xs rounded-full font-semibold ${
                                s.status === 'RETURNED'
                                  ? 'bg-rose-100 text-rose-700'
                                  : s.due > 0
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-green-100 text-green-800'
                              }`}>
                                {s.status === 'RETURNED' ? 'RETURNED' : s.due > 0 ? 'DUE' : 'COMPLETED'}
                              </span>
                            </td>
                            <td className="py-2 px-4 text-center">
                              <div className="inline-flex items-center justify-center gap-2">
                                <button 
                                  onClick={() => setSelectedSaleInvoice(s)}
                                  className="px-3 py-1 bg-secondary text-secondary-foreground rounded text-xs sm:text-sm hover:bg-muted shadow-sm cursor-pointer whitespace-nowrap"
                                >
                                  View Invoice
                                </button>
                                {canReturnSale && s.status !== 'RETURNED' && (
                                  <button
                                    onClick={() => setSaleToReturn(s)}
                                    className="px-3 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded text-xs sm:text-sm hover:bg-rose-100 cursor-pointer whitespace-nowrap"
                                  >
                                    Return
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                        {filteredSales?.length === 0 && (
                          <tr><td colSpan={8} className="text-center py-6 text-muted-foreground">No invoices found.</td></tr>
                        )}
                      </tbody>
                    </table>
                    </div>
                    <Pagination
                      currentPage={salesPage}
                      totalItems={filteredSales?.length || 0}
                      pageSize={PAGE_SIZE}
                      onPageChange={setSalesPage}
                    />
                    </>
                  )}
                </div>
              )}

              {activeTab === 'purchases' && (
                <div>
                  {isLoadingPurchases ? <p>Loading...</p> : (
                    <>
                    <div className="overflow-x-auto">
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
                        {(filteredPurchases || [])
                          .slice((purchasesPage - 1) * PAGE_SIZE, purchasesPage * PAGE_SIZE)
                          .map((p: any) => (
                          <tr key={p.id} className="border-b hover:bg-muted/30">
                            <td className="py-2 px-4 whitespace-nowrap">{formatDateBD(p.createdAt)}</td>
                            <td className="py-2 px-4 font-semibold text-primary whitespace-nowrap">PURCHASE-#{p.id}</td>
                            <td className="py-2 px-4">{p.supplier?.name}</td>
                            <td className="py-2 px-4 text-right font-semibold whitespace-nowrap">৳ {Number(p.total || 0).toFixed(2)}</td>
                            <td className="py-2 px-4 text-right text-green-600 whitespace-nowrap">৳ {Number(p.paid || 0).toFixed(2)}</td>
                            <td className="py-2 px-4 text-right text-red-600 whitespace-nowrap">৳ {Number(p.due || 0).toFixed(2)}</td>
                            <td className="py-2 px-4 text-center">
                              <span className={`px-2 py-1 text-xs rounded-full ${p.due > 0 ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}`}>
                                {p.due > 0 ? 'DUE' : 'COMPLETED'}
                              </span>
                            </td>
                            <td className="py-2 px-4 text-center">
                              <button 
                                onClick={() => setSelectedPurchaseInvoice(p)}
                                className="px-3 py-1 bg-secondary text-secondary-foreground rounded text-xs sm:text-sm hover:bg-muted shadow-sm cursor-pointer whitespace-nowrap"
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
                    </div>
                    <Pagination
                      currentPage={purchasesPage}
                      totalItems={filteredPurchases?.length || 0}
                      pageSize={PAGE_SIZE}
                      onPageChange={setPurchasesPage}
                    />
                    </>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Unified Sale Invoice Modal */}
      {selectedSaleInvoice && (
        <SaleInvoiceModal
          invoiceData={selectedSaleInvoice}
          titlePrefix="Invoice"
          autoDownload={false}
          onClose={() => setSelectedSaleInvoice(null)}
        />
      )}

      {/* Purchase Invoice Modal */}
      {selectedPurchaseInvoice && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] flex flex-col">
            <div className="no-print p-4 border-b flex justify-between items-center bg-gray-50 rounded-t-lg">
              <h2 className="text-xl font-bold">Supplier Invoice</h2>
              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                <button 
                  onClick={handlePrintPurchase} 
                  className="px-4 py-2 bg-primary text-white rounded-lg font-medium shadow-sm hover:bg-primary/90 inline-flex items-center gap-2 text-sm cursor-pointer whitespace-nowrap transition-colors"
                >
                  Print / PDF
                </button>
                <button 
                  onClick={() => setSelectedPurchaseInvoice(null)} 
                  className="px-4 py-2 border border-gray-300 bg-white hover:bg-gray-100 text-gray-700 rounded-lg font-medium text-sm cursor-pointer whitespace-nowrap transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
            
            <div className="p-8 overflow-y-auto text-black" id="print-section">
              <div className="text-center mb-8">
                <h1 className="text-2xl font-bold">{selectedPurchaseInvoice?.shop?.name || shops?.[0]?.name || 'My Showroom'}</h1>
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
                  <p className="text-sm text-gray-600">Date: {formatDateBD(selectedPurchaseInvoice.createdAt)}</p>
                  <p className="text-sm text-gray-600">Time: {new Date(selectedPurchaseInvoice.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}</p>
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
                    {selectedPurchaseInvoice.items?.map((item: any, idx: number) => {
                      const prodName =
                        item.name ||
                        item.product?.name ||
                        products.find((p: any) => String(p.id) === String(item.productId))?.name ||
                        'Product';
                      return (
                      <tr key={item.id || idx} className="border-b">
                        <td className="p-2">{idx + 1}</td>
                        <td className="p-2 font-medium">{prodName}</td>
                        <td className="p-2 text-center">{item.quantity}</td>
                        <td className="p-2 text-right">৳ {Number(item.unitPrice || 0).toFixed(2)}</td>
                        <td className="p-2 text-right font-semibold">৳ {Number(item.total || 0).toFixed(2)}</td>
                      </tr>
                      );
                    })}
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
                          <td className="p-2">
                            {formatDateTimeBD(payment.date || payment.createdAt)}
                          </td>
                          <td className="p-2">{payment.paymentMethod}</td>
                          <td className="p-2 text-right text-green-600 font-medium">৳ {Number(payment.amount || 0).toFixed(2)}</td>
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
                    <span className="font-semibold text-lg">৳ {Number(selectedPurchaseInvoice.total || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between mb-2 border-b border-gray-200 pb-2">
                    <span className="text-gray-600">Total Paid:</span>
                    <span className="font-semibold text-green-600 text-lg">৳ {Number(selectedPurchaseInvoice.paid || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between pt-2">
                    <span className="font-bold text-xl">Remaining Due:</span>
                    <span className="font-bold text-xl text-red-600">৳ {Number(selectedPurchaseInvoice.due || 0).toFixed(2)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(saleToReturn)}
        title="Return / Cancel Invoice?"
        message={`Are you sure you want to return invoice "${saleToReturn?.invoiceNo}"? All sold product quantities will be restored to inventory stock and any unpaid due will be cleared from the customer's balance.`}
        confirmText="Yes, Return & Restore Stock"
        cancelText="Keep Invoice"
        variant="danger"
        isLoading={isReturning}
        onConfirm={handleConfirmReturn}
        onCancel={() => setSaleToReturn(null)}
      />

      {/* Print styles injected directly to apply only when printing */}
      <style dangerouslySetInnerHTML={{__html: `
        @media print {
          body * {
            visibility: hidden;
          }
          #print-section, #print-section *, #invoice-print-section, #invoice-print-section * {
            visibility: visible;
          }
          #print-section, #invoice-print-section {
            position: fixed;
            left: 0;
            top: 0;
            width: 100%;
            padding: 15px;
            background: #ffffff;
          }
          .no-print {
            display: none !important;
          }
        }
      `}} />
    </AppLayout>
  );
}