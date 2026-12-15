'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import { downloadInvoicePDF } from '../utils/pdfGenerator';
import { getImageUrl, formatDateBD } from '../lib/utils';
import { useGetShopsQuery } from '../store/apiSlice';
import toast from 'react-hot-toast';

interface SaleInvoiceModalProps {
  invoiceData: any;
  titlePrefix?: 'Invoice' | 'Sales Order' | 'Payment Receipt';
  autoDownload?: boolean;
  onClose: () => void;
}

interface PrintableRow {
  index: number;
  key: string;
  description: string;
  qty: number;
  unitPrice: number;
  amount: number;
}

interface InvoicePageSlice {
  pageNumber: number;
  rows: PrintableRow[];
  isFirst: boolean;
  isLast: boolean;
}

function formatMoney(num: any): string {
  return Number(num || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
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

function paginateRowsForA4(
  allRows: PrintableRow[],
  summaryExtraRows: number
): InvoicePageSlice[] {
  // Exact A4 (210mm x 297mm) row budgets so single-page invoices fit cleanly on 1 A4 sheet
  // and longer invoices split cleanly across multiple full-design A4 pages without clipping.
  const singlePageCapacity = Math.max(4, 11 - Math.max(0, summaryExtraRows - 2));
  const firstPageMultiCapacity = 16;
  const middlePageCapacity = 20;
  const lastPageCapacity = Math.max(4, 14 - Math.max(0, summaryExtraRows - 2));

  if (allRows.length <= singlePageCapacity) {
    return [
      {
        pageNumber: 1,
        rows: allRows,
        isFirst: true,
        isLast: true,
      },
    ];
  }

  const chunks: PrintableRow[][] = [];
  let cursor = 0;

  // Page 1 (full header + customer + meta, no totals)
  chunks.push(allRows.slice(cursor, cursor + firstPageMultiCapacity));
  cursor += firstPageMultiCapacity;

  // Middle & Last pages
  while (cursor < allRows.length) {
    const remaining = allRows.length - cursor;
    if (remaining <= lastPageCapacity) {
      chunks.push(allRows.slice(cursor));
      cursor = allRows.length;
    } else if (remaining <= middlePageCapacity) {
      // All remaining items fit on this page, but totals need a clean dedicated final page
      chunks.push(allRows.slice(cursor));
      cursor = allRows.length;
      chunks.push([]);
    } else {
      chunks.push(allRows.slice(cursor, cursor + middlePageCapacity));
      cursor += middlePageCapacity;
    }
  }

  // Edge case: if all items fit on Page 1 (e.g. 12..16 items) but totals didn't fit on Page 1
  if (chunks.length === 1) {
    chunks.push([]);
  }

  return chunks.map((rows, idx) => ({
    pageNumber: idx + 1,
    rows,
    isFirst: idx === 0,
    isLast: idx === chunks.length - 1,
  }));
}

export function SaleInvoiceModal({
  invoiceData,
  titlePrefix = 'Invoice',
  autoDownload = false,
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
    } catch (err) {
      console.warn('Invoice PDF generation warning:', err);
      if (!isAuto) {
        toast.error('Could not generate PDF. You can use the Print button.');
      }
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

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
  const liveShop =
    shops.find(
      (s: any) =>
        (invoiceData.shopId && String(s.id) === String(invoiceData.shopId)) ||
        (shop.id && String(s.id) === String(shop.id))
    ) || shops[0];

  const shopLogo = shop.logo || liveShop?.logo || '';
  const shopName = shop.name || liveShop?.name || 'My Showroom';
  const shopAddress = shop.address || liveShop?.address || '';
  const shopPhone = shop.phone || liveShop?.phone || '';
  const shopPhone2 = shop.phone2 || liveShop?.phone2 || '';
  const shopEmail = shop.email || liveShop?.email || '';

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

  // Build unified chronological payment ledger (initial payment + every subsequent due payment)
  const rawPayments = Array.isArray(invoiceData.payments) ? invoiceData.payments : [];
  const laterPaymentsTotal = rawPayments.reduce(
    (sum: number, p: any) => sum + (Number(p.amount) || 0),
    0
  );
  const initialPaid = Math.max(0, Math.round((paid - laterPaymentsTotal) * 100) / 100);

  const paymentLines: { key: string; dateLabel: string; method: string; amount: number }[] = [];
  if (initialPaid > 0) {
    paymentLines.push({
      key: 'initial-payment',
      dateLabel: formatDateBD(validDate),
      method: String(invoiceData.paymentMethod || 'CASH').toUpperCase(),
      amount: initialPaid,
    });
  }
  rawPayments.forEach((pm: any, idx: number) => {
    const amt = Number(pm.amount) || 0;
    if (amt <= 0) return;
    paymentLines.push({
      key: pm.id || `pm-${idx}`,
      dateLabel: formatDateBD(pm.date || pm.createdAt || validDate),
      method: String(pm.paymentMethod || 'CASH').toUpperCase(),
      amount: amt,
    });
  });

  if (paymentLines.length === 0 && paid > 0) {
    paymentLines.push({
      key: 'paid-single',
      dateLabel: formatDateBD(validDate),
      method: String(invoiceData.paymentMethod || 'CASH').toUpperCase(),
      amount: paid,
    });
  }

  // Build unified table rows (all items + optional delivery charge)
  const printableRows: PrintableRow[] = items.map((item: any, idx: number) => {
    const qty = Number(item.quantity) || 1;
    const unitPrice = Number(item.unitPrice ?? item.price ?? 0);
    const amount = Number(item.total ?? unitPrice * qty);
    return {
      index: idx + 1,
      key: item.id || `${idx}-${item.name}`,
      description: item.customName || item.name || item.product?.name || 'Product',
      qty,
      unitPrice,
      amount,
    };
  });

  if (deliveryCharge > 0) {
    printableRows.push({
      index: printableRows.length + 1,
      key: 'delivery-charge-row',
      description: 'Delivery Charge',
      qty: 1,
      unitPrice: deliveryCharge,
      amount: deliveryCharge,
    });
  }

  const summaryExtraRows =
    paymentLines.length +
    (discount > 0 ? 1 : 0) +
    (loyaltyDiscount > 0 ? 1 : 0) +
    (vat > 0 ? 1 : 0) +
    (change > 0 ? 2 : 0);

  const pages = paginateRowsForA4(printableRows, summaryExtraRows);
  const totalPages = pages.length;
  const docHeading = titlePrefix === 'Sales Order' ? 'Sales Order' : 'Invoice';

  return (
    <>
      <div className="fixed inset-0 bg-black/65 backdrop-blur-[2px] flex items-center justify-center z-50 p-3 sm:p-4 overflow-y-auto print-modal-wrapper">
        <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
          {/* Modal Top Action Bar */}
          <div className="no-print px-4 py-3 border-b flex flex-wrap justify-between items-center gap-3 bg-gray-50 shrink-0">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-gray-900">
                {titlePrefix} #{invoiceData.invoiceNo || 'INV'}
                {totalPages > 1 && (
                  <span className="ml-2 text-xs font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                    {totalPages} A4 Pages
                  </span>
                )}
              </h2>
              <p className="text-xs text-emerald-700 font-medium">
                {downloading
                  ? 'Downloading A4 PDF invoice...'
                  : autoDownload
                  ? 'Saved successfully — PDF auto-downloaded'
                  : 'Standard A4 (210 × 297 mm) — Ready to Download PDF or Print'}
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

          {/* Scrollable A4 Pages Preview */}
          <div className="p-4 sm:p-6 overflow-y-auto bg-gray-200 flex justify-center items-start print-scroll-reset">
            <div id="active-sale-invoice-print" className="flex flex-col gap-6 print:gap-0">
              {pages.map((page) => (
                <div
                  key={page.pageNumber}
                  className="invoice-a4-page text-gray-900 bg-white shadow-md relative flex flex-col shrink-0 overflow-hidden"
                  style={{
                    width: '210mm',
                    height: '297mm',
                    fontFamily: 'sans-serif',
                  }}
                >
                  {/* Full Branded Header Band Repeated on Every A4 Page */}
                  <div className="bg-primary/[0.06] px-10 pt-7 pb-5 border-b border-primary/15 shrink-0">
                    <div className="flex justify-between items-start gap-6">
                      {/* Left: Logo + Shop Name */}
                      <div className="flex items-center gap-3 max-w-[50%]">
                        {shopLogo && (
                          <img
                            src={getImageUrl(shopLogo)}
                            alt={shopName}
                            className="w-16 h-16 rounded-xl border border-primary/25 bg-white object-contain p-1 shadow-xs shrink-0"
                          />
                        )}
                        <div>
                          <h2 className="text-xl sm:text-2xl font-bold text-primary tracking-tight leading-tight">
                            {shopName}
                          </h2>
                          {!page.isFirst && (
                            <p className="text-[11px] text-primary/70 font-medium mt-0.5">
                              {customer?.name || 'Walk-in Customer'}
                              {customer?.phone ? ` • ${customer.phone}` : ''}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Right: Address + Hotline */}
                      <div className="text-right text-[11px] text-gray-700 flex flex-col items-end max-w-[50%]">
                        {shopAddress && (
                          <p className="whitespace-pre-line leading-snug text-gray-700">
                            {shopAddress}
                          </p>
                        )}
                        {shopPhone && (
                          <p className="font-bold text-primary mt-0.5">Hotline: {shopPhone}</p>
                        )}
                        {shopPhone2 && (
                          <p className="font-semibold text-gray-800">{shopPhone2}</p>
                        )}
                        {shopEmail && <p className="text-gray-600">{shopEmail}</p>}
                      </div>
                    </div>

                    {/* Invoice Title Bar */}
                    <div className="mt-3 pt-2.5 border-t border-primary/10 flex justify-between items-baseline">
                      <span className="text-[11px] uppercase tracking-widest text-primary/70 font-semibold">
                        {invoiceData.status === 'RETURNED'
                          ? 'Returned / Cancelled'
                          : due > 0
                          ? 'Due Invoice'
                          : 'Paid Invoice'}
                        {!page.isFirst ? ' (Continued)' : ''}
                      </span>
                      <h1 className="text-2xl font-bold text-primary tracking-tight">
                        {docHeading} {invoiceData.invoiceNo || ''}
                      </h1>
                    </div>
                  </div>

                  {/* Page Body */}
                  <div className="px-10 py-5 flex-1 flex flex-col min-h-0">
                    {/* Customer & Meta Block on Page 1 Only */}
                    {page.isFirst && (
                      <>
                        <div className="mb-4 text-xs text-gray-800">
                          <p className="font-bold text-sm text-gray-900">
                            {customer?.name || 'Walk-in Customer'}
                          </p>
                          {customer?.address && (
                            <p className="text-gray-700 mt-0.5">{customer.address}</p>
                          )}
                          {customer?.phone && (
                            <p className="text-gray-800 mt-0.5">
                              Mobile: <span className="font-medium">{customer.phone}</span>
                            </p>
                          )}
                          {customer?.phone2 && (
                            <p className="text-gray-700">Alt Phone: {customer.phone2}</p>
                          )}
                        </div>

                        <div className="grid grid-cols-4 gap-4 mb-5 pb-2.5 border-b border-gray-200 text-xs text-gray-800">
                          <div>
                            <p className="font-bold text-gray-900 mb-0.5">Invoice Date</p>
                            <p className="text-gray-700">{formatDateBD(validDate)}</p>
                          </div>
                          <div>
                            <p className="font-bold text-gray-900 mb-0.5">Time</p>
                            <p className="text-gray-700">
                              {validDate.toLocaleTimeString('en-US', {
                                hour: 'numeric',
                                minute: '2-digit',
                                hour12: true,
                              })}
                            </p>
                          </div>
                          <div>
                            <p className="font-bold text-gray-900 mb-0.5">Source</p>
                            <p className="text-gray-700 font-medium">{invoiceData.invoiceNo || '-'}</p>
                          </div>
                          <div>
                            <p className="font-bold text-gray-900 mb-0.5">Salesperson:</p>
                            <p className="text-gray-700">
                              {invoiceData.sellerName || invoiceData.seller?.name || 'Staff'}
                            </p>
                          </div>
                        </div>
                      </>
                    )}

                    {/* Items Table (Rendered on Every Page that has Rows) */}
                    {page.rows.length > 0 && (
                      <table className="w-full mb-4 text-left border-collapse text-xs text-gray-800">
                        <thead>
                          <tr className="border-b-2 border-primary text-primary">
                            <th className="py-2 px-2 font-bold w-8 text-center">#</th>
                            <th className="py-2 px-2 font-bold">Description</th>
                            <th className="py-2 px-2 font-bold text-right w-20">Quantity</th>
                            <th className="py-2 px-2 font-bold text-right w-28">Unit Price</th>
                            <th className="py-2 px-2 font-bold text-right w-32">Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {page.rows.map((row, idx) => (
                            <tr
                              key={row.key}
                              className={`border-b border-gray-200 ${
                                idx % 2 === 1 ? 'bg-gray-50/90' : 'bg-white'
                              }`}
                            >
                              <td className="py-1.5 px-2 text-gray-500 text-center">{row.index}</td>
                              <td className="py-1.5 px-2 font-medium text-gray-900">
                                {row.description}
                              </td>
                              <td className="py-1.5 px-2 text-gray-700 text-right tabular-nums">
                                {row.qty.toFixed(2)}
                              </td>
                              <td className="py-1.5 px-2 text-gray-700 text-right tabular-nums">
                                ৳ {formatMoney(row.unitPrice)}
                              </td>
                              <td className="py-1.5 px-2 text-gray-900 font-semibold text-right tabular-nums">
                                ৳ {formatMoney(row.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}

                    {/* Continued indicator on non-final pages */}
                    {!page.isLast && (
                      <div className="mt-2 text-right text-[11px] italic text-gray-500">
                        Continued on next page...
                      </div>
                    )}

                    {/* Totals & Multi-Payment Ledger on the Final Page Only */}
                    {page.isLast && (
                      <div className="flex justify-between items-start gap-6 text-xs mt-1">
                        {/* Left: Payment Communication & Status */}
                        <div className="w-[46%] text-gray-800 space-y-1.5 pt-1">
                          <p>
                            Payment Communication:{' '}
                            <span className="font-bold text-gray-900">
                              {invoiceData.invoiceNo || '-'}
                            </span>
                          </p>
                          <p className="text-gray-600">
                            Status:{' '}
                            <span
                              className={`font-semibold ${
                                invoiceData.status === 'RETURNED'
                                  ? 'text-rose-600'
                                  : due > 0
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {invoiceData.status === 'RETURNED'
                                ? 'Returned / Cancelled'
                                : due > 0
                                ? 'Partial Payment (Due Remaining)'
                                : 'Paid in Full'}
                            </span>
                          </p>
                          {invoiceData.note && (
                            <p className="text-[11px] text-gray-500 italic leading-relaxed">
                              Note: {invoiceData.note}
                            </p>
                          )}
                        </div>

                        {/* Right: Clean Tabular Summary + Every Payment Line */}
                        <div className="w-[50%]">
                          <div className="border-t border-gray-200">
                            <div className="flex justify-between py-1.5 px-2 bg-gray-50 border-b border-gray-200">
                              <span className="text-gray-700">Untaxed Amount</span>
                              <span className="font-medium tabular-nums">
                                ৳ {formatMoney(subTotal + deliveryCharge)}
                              </span>
                            </div>

                            {discount > 0 && (
                              <div className="flex justify-between py-1.5 px-2 border-b border-gray-200">
                                <span className="text-gray-700">Discount</span>
                                <span className="text-rose-600 tabular-nums">
                                  - ৳ {formatMoney(discount)}
                                </span>
                              </div>
                            )}

                            {loyaltyDiscount > 0 && (
                              <div className="flex justify-between py-1.5 px-2 border-b border-gray-200">
                                <span className="text-gray-700">
                                  Loyalty Redeem ({loyaltyPointsUsed} pts)
                                </span>
                                <span className="text-rose-600 tabular-nums">
                                  - ৳ {formatMoney(loyaltyDiscount)}
                                </span>
                              </div>
                            )}

                            {vat > 0 && (
                              <div className="flex justify-between py-1.5 px-2 border-b border-gray-200">
                                <span className="text-gray-700">
                                  VAT {vatPercent > 0 ? `(${vatPercent}%)` : ''}
                                </span>
                                <span className="tabular-nums">+ ৳ {formatMoney(vat)}</span>
                              </div>
                            )}

                            <div className="flex justify-between py-1.5 px-2 text-primary font-bold text-sm border-b border-gray-300 bg-white">
                              <span>Total</span>
                              <span className="tabular-nums">৳ {formatMoney(netTotal)}</span>
                            </div>

                            {paymentLines.map((pl, idx) => (
                              <div
                                key={pl.key}
                                className={`flex justify-between py-1.5 px-2 border-b border-gray-200 italic text-gray-700 ${
                                  idx % 2 === 0 ? 'bg-gray-50/70' : 'bg-white'
                                }`}
                              >
                                <span className="pr-2">
                                  Paid on {pl.dateLabel} using {pl.method}
                                </span>
                                <span className="font-medium text-gray-900 not-italic tabular-nums whitespace-nowrap">
                                  ৳ {formatMoney(pl.amount)}
                                </span>
                              </div>
                            ))}

                            <div
                              className={`flex justify-between py-1.5 px-2 font-bold text-sm border-b border-gray-300 ${
                                due > 0
                                  ? 'bg-rose-50/70 text-rose-700'
                                  : 'bg-gray-100 text-gray-900'
                              }`}
                            >
                              <span>Amount Due</span>
                              <span className="tabular-nums">৳ {formatMoney(due)}</span>
                            </div>

                            {change > 0 && (
                              <>
                                <div className="flex justify-between py-1 px-2 text-[11px] text-gray-600">
                                  <span>Cash Tendered</span>
                                  <span className="tabular-nums">৳ {formatMoney(tendered)}</span>
                                </div>
                                <div className="flex justify-between py-1 px-2 border-b border-gray-200 text-[11px] font-semibold text-emerald-700">
                                  <span>Change Returned</span>
                                  <span className="tabular-nums">৳ {formatMoney(change)}</span>
                                </div>
                              </>
                            )}
                          </div>

                          <div className="mt-2 text-right text-[11px] text-gray-700">
                            <p className="font-semibold text-gray-800">Total amount in words:</p>
                            <p className="italic text-gray-500">{numberToWords(netTotal)}</p>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Footer Pinned to Bottom of Every A4 Page (Page Number ONLY shown when > 1 page!) */}
                    <div className="mt-auto pt-4 shrink-0">
                      <div className="border-t border-gray-400 pt-2.5 flex justify-between items-end gap-4 text-[10.5px] text-gray-600">
                        <ul className="list-disc list-inside space-y-0.5">
                          <li>Goods sold are not returnable without a valid receipt.</li>
                          <li>
                            Warranty claims (if applicable) must be accompanied by the original
                            invoice.
                          </li>
                          <li>Please check your items carefully before leaving the premises.</li>
                          <li>Thank you for choosing {shopName}! We appreciate your business.</li>
                        </ul>
                        <div className="text-right shrink-0 text-[10px] text-gray-400">
                          {totalPages > 1 && (
                            <p className="font-semibold text-gray-700 text-[11px]">
                              Page {page.pageNumber} / {totalPages}
                            </p>
                          )}
                          <p className="mt-0.5">Powered by Al-amin POS</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Exact Bangladeshi A4 Print Isolation CSS */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @page {
              size: A4 portrait;
              margin: 0;
            }
            @media print {
              html, body {
                margin: 0 !important;
                padding: 0 !important;
                background: white !important;
              }
              body * {
                visibility: hidden;
              }
              #active-sale-invoice-print,
              #active-sale-invoice-print * {
                visibility: visible;
              }
              #active-sale-invoice-print {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                width: 210mm !important;
                gap: 0 !important;
              }
              .invoice-a4-page {
                width: 210mm !important;
                height: 297mm !important;
                margin: 0 !important;
                box-shadow: none !important;
                page-break-after: always !important;
                break-after: page !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              .invoice-a4-page:last-child {
                page-break-after: auto !important;
                break-after: auto !important;
              }
              .no-print {
                display: none !important;
              }
              .print-modal-wrapper {
                position: static !important;
                background: white !important;
                padding: 0 !important;
                overflow: visible !important;
              }
              .print-scroll-reset {
                overflow: visible !important;
                padding: 0 !important;
                background: white !important;
              }
            }
          `,
        }}
      />
    </>
  );
}
