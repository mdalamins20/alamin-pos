'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import { downloadInvoicePDF } from '../utils/pdfGenerator';
import { getImageUrl } from '../lib/utils';
import { useGetShopsQuery } from '../store/apiSlice';
import toast from 'react-hot-toast';

interface SaleInvoiceModalProps {
  invoiceData: any;
  titlePrefix?: 'Invoice' | 'Sales Order';
  autoDownload?: boolean;
  onClose: () => void;
}

function numberToWords(num: number): string {
  const n = Math.floor(Math.max(0, Number(num) || 0));
  if (n === 0) return 'Zero Taka Only';
  const a = [
    '', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ',
    'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ',
    'Seventeen ', 'Eighteen ', 'Nineteen ',
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const inWords = (val: number): string => {
    if (val < 20) return a[val];
    if (val < 100) return b[Math.floor(val / 10)] + (val % 10 !== 0 ? '-' + a[val % 10] : ' ');
    if (val < 1000) return a[Math.floor(val / 100)] + 'Hundred ' + (val % 100 !== 0 ? 'and ' + inWords(val % 100) : '');
    if (val < 100000) return inWords(Math.floor(val / 1000)) + 'Thousand ' + (val % 1000 !== 0 ? inWords(val % 1000) : '');
    if (val < 10000000) return inWords(Math.floor(val / 100000)) + 'Lakh ' + (val % 100000 !== 0 ? inWords(val % 100000) : '');
    return inWords(Math.floor(val / 10000000)) + 'Crore ' + (val % 10000000 !== 0 ? inWords(val % 10000000) : '');
  };

  return inWords(n).trim() + ' Taka Only';
}

export function SaleInvoiceModal({
  invoiceData,
  titlePrefix = 'Invoice',
  autoDownload = true,
  onClose,
}: SaleInvoiceModalProps) {
  const [downloading, setDownloading] = useState(false);
  const autoDownloadedRef = useRef<string | null>(null);
  const { data: shops = [] } = useGetShopsQuery({});

  const invoiceKey = invoiceData?.id || invoiceData?.invoiceNo || null;

  const handleDownloadPDF = async (isAuto = false) => {
    if (!invoiceData) return;
    setDownloading(true);
    try {
      const ok = await downloadInvoicePDF(
        'active-sale-invoice-print',
        invoiceData.invoiceNo || 'Invoice'
      );
      if (ok && !isAuto) {
        toast.success(`Downloaded ${invoiceData.invoiceNo || 'Invoice'}.pdf`);
      } else if (!ok && !isAuto) {
        toast.error('Could not generate PDF. You can use the Print button.');
      }
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // Auto-download PDF once when a new invoice opens and finishes painting
  useEffect(() => {
    if (!invoiceData || !autoDownload || !invoiceKey) return;
    if (autoDownloadedRef.current === invoiceKey) return;
    autoDownloadedRef.current = invoiceKey;

    const timer = setTimeout(() => {
      handleDownloadPDF(true);
    }, 400);

    return () => clearTimeout(timer);
  }, [invoiceKey, autoDownload]);

  if (!invoiceData) return null;

  const shop = invoiceData.shop || {};
  const liveShop = shops.find(
    (s: any) =>
      (invoiceData.shopId && String(s.id) === String(invoiceData.shopId)) ||
      (shop.id && String(s.id) === String(shop.id))
  );
  // H9: Resolve live logo from cached shops list instead of embedding base64 in every sale doc
  const shopLogo = shop.logo || liveShop?.logo || '';
  const shopName = shop.name || liveShop?.name || 'My Showroom';
  const customer = invoiceData.customer || null;
  const items = Array.isArray(invoiceData.items) ? invoiceData.items : [];
  const subTotal = Number(invoiceData.totalAmount ?? invoiceData.subtotal ?? 0);
  const discount = Number(invoiceData.discount || 0);
  const loyaltyDiscount = Number(invoiceData.loyaltyDiscount || 0);
  const loyaltyPointsUsed = Number(invoiceData.loyaltyPointsUsed || 0);
  const vatPercent = Number(invoiceData.vatPercent || 0);
  const vat = Number(invoiceData.vat || 0);
  const deliveryCharge = Number(invoiceData.deliveryCharge || 0);
  const netTotal = Number(
    invoiceData.netTotal ?? Math.max(0, subTotal - discount - loyaltyDiscount + vat + deliveryCharge)
  );
  const paid = Number(invoiceData.paid || 0);
  const tendered = Number(invoiceData.tendered ?? paid);
  const change = Number(invoiceData.change ?? Math.max(0, tendered - netTotal));
  const due = Number(invoiceData.due ?? Math.max(0, netTotal - paid));
  const createdDate = invoiceData.createdAt ? new Date(invoiceData.createdAt) : new Date();
  const validDate = isNaN(createdDate.getTime()) ? new Date() : createdDate;

  return (
    <>
      <div className="fixed inset-0 bg-black/65 backdrop-blur-[2px] flex items-center justify-center z-50 p-3 sm:p-4 overflow-y-auto print-modal-wrapper">
        <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
          {/* Modal Header — Buttons strictly side-by-side */}
          <div className="no-print px-4 py-3 border-b flex flex-wrap justify-between items-center gap-3 bg-gray-50 shrink-0">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-gray-900">
                {titlePrefix} #{invoiceData.invoiceNo}
              </h2>
              <p className="text-xs text-emerald-700 font-medium">
                {downloading
                  ? 'Downloading PDF invoice...'
                  : autoDownload
                  ? 'Order saved successfully — PDF auto-downloaded'
                  : 'Order saved successfully — Download PDF or Print below'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={downloading}
                onClick={() => handleDownloadPDF(false)}
                className="px-3.5 py-2 bg-primary text-white rounded-lg font-medium shadow-sm hover:bg-primary/90 inline-flex items-center gap-1.5 text-xs sm:text-sm cursor-pointer whitespace-nowrap disabled:opacity-60 transition-colors"
              >
                <Download className="w-4 h-4" />
                {downloading ? 'Saving...' : 'Download PDF'}
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="px-3.5 py-2 bg-emerald-600 text-white rounded-lg font-medium shadow-sm hover:bg-emerald-700 inline-flex items-center gap-1.5 text-xs sm:text-sm cursor-pointer whitespace-nowrap transition-colors"
              >
                <Printer className="w-4 h-4" />
                Print
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 border border-gray-300 bg-white hover:bg-gray-100 text-gray-700 rounded-lg font-medium inline-flex items-center gap-1 text-xs sm:text-sm cursor-pointer whitespace-nowrap transition-colors"
              >
                <X className="w-4 h-4" />
                Close
              </button>
            </div>
          </div>

          {/* Scrollable A4 Invoice Preview */}
          <div className="p-4 sm:p-8 overflow-y-auto bg-gray-200 flex justify-center print-scroll-reset">
            <div
              id="active-sale-invoice-print"
              className="p-8 sm:p-10 text-black bg-white shadow-md relative flex flex-col shrink-0"
              style={{ width: '210mm', minHeight: '297mm', fontFamily: 'sans-serif' }}
            >
              {/* Shop Header */}
              <div className="flex justify-between items-start mb-6">
                <div className="flex flex-col items-start gap-2">
                  {shopLogo && (
                    <img
                      src={getImageUrl(shopLogo)}
                      alt="Shop Logo"
                      className="w-24 h-24 rounded border-2 border-primary object-contain p-1"
                    />
                  )}
                  <h2 className="text-3xl font-bold text-primary uppercase tracking-wide">
                    {shopName}
                  </h2>
                </div>
                <div className="text-right text-sm text-gray-800 flex flex-col items-end">
                  {shop.address && <p className="whitespace-pre-line">{shop.address}</p>}
                  {shop.phone && (
                    <p className="font-bold text-primary mt-1">Phone: {shop.phone}</p>
                  )}
                  {shop.phone2 && <p className="font-bold">Phone 2: {shop.phone2}</p>}
                  {shop.email && <p>Email: {shop.email}</p>}
                </div>
              </div>

              {/* Title Bar */}
              <div className="flex justify-end mb-8 relative">
                <div className="py-2 pr-4 pl-12 bg-primary/10 rounded-l-full">
                  <h1 className="text-3xl font-bold text-primary">
                    {titlePrefix} {invoiceData.invoiceNo || ''}
                  </h1>
                </div>
              </div>

              {/* Customer Details */}
              <div className="mb-6 text-sm text-gray-800 border-l-4 border-primary pl-4">
                <h3 className="text-lg font-bold text-gray-700 mb-1">Bill To:</h3>
                <p className="font-bold text-lg">{customer?.name || 'Walk-in Customer'}</p>
                {customer?.address && <p>{customer.address}</p>}
                {customer?.phone && <p>Phone: {customer.phone}</p>}
                {customer?.phone2 && <p>Alt Phone: {customer.phone2}</p>}
              </div>

              {/* Meta Row */}
              <div className="flex mb-8 text-sm text-gray-800 bg-gray-50 p-4 rounded border border-gray-200">
                <div className="w-1/4">
                  <p className="font-bold mb-1 text-gray-600">Invoice Date</p>
                  <p>{validDate.toLocaleDateString('en-GB')}</p>
                </div>
                <div className="w-1/4">
                  <p className="font-bold mb-1 text-gray-600">Time</p>
                  <p>
                    {validDate.toLocaleTimeString('en-US', {
                      hour: 'numeric',
                      minute: 'numeric',
                      hour12: true,
                    })}
                  </p>
                </div>
                <div className="w-1/4">
                  <p className="font-bold mb-1 text-gray-600">Source</p>
                  <p>{invoiceData.invoiceNo || '-'}</p>
                </div>
                <div className="w-1/4">
                  <p className="font-bold mb-1 text-gray-600">Salesperson:</p>
                  <p>{invoiceData.sellerName || 'Staff'}</p>
                </div>
              </div>

              {/* Items Table */}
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
                  {items.map((item: any, index: number) => {
                    const qty = Number(item.quantity) || 1;
                    const unitPrice = Number(item.unitPrice ?? item.price ?? 0);
                    const lineTotal = Number(item.total ?? unitPrice * qty);
                    return (
                      <tr key={item.id || `${index}-${item.name}`} className="border-b border-gray-200">
                        <td className="py-3 px-4 text-gray-700 text-center">{index + 1}</td>
                        <td className="py-3 px-4 font-medium text-gray-800">
                          {item.customName || item.name || 'Product'}
                        </td>
                        <td className="py-3 px-4 text-gray-700 text-center">{qty}</td>
                        <td className="py-3 px-4 text-gray-700 text-right">৳ {unitPrice.toFixed(2)}</td>
                        <td className="py-3 px-4 text-gray-800 font-semibold text-right">
                          ৳ {lineTotal.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Bottom Section */}
              <div className="flex justify-between items-start text-sm">
                <div className="w-1/2 text-gray-800 pr-4">
                  <p className="mb-4">
                    Payment Communication:{' '}
                    <span className="font-bold">{invoiceData.invoiceNo}</span>
                  </p>
                  <div className="mt-4 mb-4">
                    <h4 className="font-bold text-gray-800 mb-2 border-b border-gray-200 pb-1">
                      Payment Details
                    </h4>
                    <table className="w-full text-sm">
                      <tbody>
                        <tr className="border-b border-gray-100 last:border-0">
                          <td className="py-1 text-gray-600">
                            {validDate.toLocaleDateString('en-GB')}
                          </td>
                          <td className="py-1 text-gray-600 uppercase">
                            {invoiceData.paymentMethod || 'CASH'}
                          </td>
                          <td className="py-1 text-right font-semibold text-green-600">
                            ৳ {paid.toFixed(2)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="w-[45%]">
                  <div className="flex justify-between py-2 bg-gray-50 px-2 border-b border-white">
                    <span>Subtotal</span>
                    <span>৳ {subTotal.toFixed(2)}</span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between py-2 px-2 border-b border-white">
                      <span>Discount</span>
                      <span className="text-red-500">- ৳ {discount.toFixed(2)}</span>
                    </div>
                  )}
                  {loyaltyDiscount > 0 && (
                    <div className="flex justify-between py-2 px-2 border-b border-white">
                      <span>Loyalty Redeem ({loyaltyPointsUsed} pts)</span>
                      <span className="text-red-500">- ৳ {loyaltyDiscount.toFixed(2)}</span>
                    </div>
                  )}
                  {vat > 0 && (
                    <div className="flex justify-between py-2 px-2 border-b border-white">
                      <span>VAT {vatPercent > 0 ? `(${vatPercent}%)` : ''}</span>
                      <span>+ ৳ {vat.toFixed(2)}</span>
                    </div>
                  )}
                  {deliveryCharge > 0 && (
                    <div className="flex justify-between py-2 px-2 border-b border-white">
                      <span>Delivery Charge</span>
                      <span>+ ৳ {deliveryCharge.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between py-2 px-2 text-primary font-bold border-b border-gray-300 text-lg mt-2">
                    <span>Net Total</span>
                    <span>৳ {netTotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between py-2 px-2 border-b border-gray-300 text-green-700">
                    <span className="font-semibold">Paid Amount</span>
                    <span className="font-bold">৳ {paid.toFixed(2)}</span>
                  </div>
                  {change > 0 && (
                    <>
                      <div className="flex justify-between py-1.5 px-2 text-xs text-gray-600">
                        <span>Cash Tendered</span>
                        <span>৳ {tendered.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between py-1.5 px-2 border-b border-gray-200 text-xs font-semibold text-emerald-700">
                        <span>Change Returned</span>
                        <span>৳ {change.toFixed(2)}</span>
                      </div>
                    </>
                  )}
                  {due > 0 && (
                    <div className="flex justify-between py-2 px-2 font-bold text-red-600">
                      <span>Due Amount</span>
                      <span>৳ {due.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="mt-3 text-right text-xs text-gray-600">
                    <p className="font-medium">Total amount in words:</p>
                    <p className="italic">{numberToWords(netTotal)}</p>
                  </div>
                </div>
              </div>

              {/* Footer terms */}
              <div className="mt-auto pt-8 border-t-2 border-gray-200 text-xs text-gray-800 pb-2">
                <h4 className="font-bold text-gray-800 mb-2 uppercase text-sm tracking-wider">
                  Terms &amp; Conditions
                </h4>
                <ul className="list-disc list-inside space-y-1 text-gray-600">
                  <li>Goods sold are not returnable without a valid receipt.</li>
                  <li>Warranty claims (if applicable) must be accompanied by the original invoice.</li>
                  <li>Please check your items carefully before leaving the premises.</li>
                  <li>Thank you for choosing {shopName}! We appreciate your business.</li>
                </ul>
                <p className="text-center text-xs text-gray-400 mt-6">Powered by Al-amin POS</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Print-only isolation CSS so clicking Print prints ONLY the clean A4 invoice */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
          @media print {
            body * {
              visibility: hidden !important;
            }
            #active-sale-invoice-print,
            #active-sale-invoice-print * {
              visibility: visible !important;
            }
            #active-sale-invoice-print {
              position: fixed !important;
              left: 0 !important;
              top: 0 !important;
              width: 100% !important;
              min-height: auto !important;
              box-shadow: none !important;
              margin: 0 !important;
              padding: 12mm !important;
              background: #ffffff !important;
            }
            .no-print {
              display: none !important;
            }
          }
        `,
        }}
      />
    </>
  );
}
