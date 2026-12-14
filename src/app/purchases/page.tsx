'use client';
import AppLayout from '@/components/AppLayout';

import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import toast from 'react-hot-toast';
import { 
  useGetPurchasesQuery, 
  useGetSuppliersQuery, 
  useCreateSupplierMutation, 
  useCreatePurchaseMutation,
  useGetProductsQuery,
  usePayPurchaseDueMutation
} from '../../store/apiSlice';

export default function PurchasesPage() {
  const [viewMode, setViewMode] = useState<'purchases' | 'suppliers'>('purchases');
  
  const { data: purchases, isLoading: isLoadingPurchases } = useGetPurchasesQuery({});
  const { data: suppliers, isLoading: isLoadingSuppliers } = useGetSuppliersQuery({});
  const { data: products } = useGetProductsQuery({});
  
  const [createSupplier] = useCreateSupplierMutation();
  const [createPurchase] = useCreatePurchaseMutation();

  const [showAddSupplierModal, setShowAddSupplierModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newSupplier, setNewSupplier] = useState({ name: '', phone: '', address: '' });

  const [showAddPurchaseModal, setShowAddPurchaseModal] = useState(false);
  const [purchaseForm, setPurchaseForm] = useState({ supplierId: '', paid: '' });
  const [purchaseItems, setPurchaseItems] = useState<{productId: any, quantity: number, unitPrice: number}[]>([]);
  const [selectedProduct, setSelectedProduct] = useState('');
  
  const [payPurchaseDue] = usePayPurchaseDueMutation();
  const [selectedPurchase, setSelectedPurchase] = useState<any>(null);
  const [payAmount, setPayAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<string>('Cash');
  
  const [showInvoice, setShowInvoice] = useState(false);
  const [paidPurchaseRecord, setPaidPurchaseRecord] = useState<any>(null);
  const [currentPaymentRecord, setCurrentPaymentRecord] = useState<any>(null);
  
  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await createSupplier(newSupplier).unwrap();
      setShowAddSupplierModal(false);
      setNewSupplier({ name: '', phone: '', address: '' });
      toast.success('Supplier added successfully!');
    } catch (err) {
      toast.error('Failed to add supplier');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddProductToPurchase = () => {
    if (!selectedProduct) return;
    const prod = products?.find((p: any) => String(p.id) === String(selectedProduct));
    if (!prod) return;
    
    // Check if already in list
    const exists = purchaseItems.find(i => String(i.productId) === String(prod.id));
    if (exists) {
      setPurchaseItems(purchaseItems.map(i => String(i.productId) === String(prod.id) ? { ...i, quantity: i.quantity + 1 } : i));
    } else {
      setPurchaseItems([...purchaseItems, { productId: prod.id, quantity: 1, unitPrice: prod.purchasePrice }]);
    }
    setSelectedProduct('');
  };

  const updatePurchaseItem = (productId: any, field: string, value: string) => {
    setPurchaseItems(purchaseItems.map(i => {
      if (String(i.productId) === String(productId)) {
        return { ...i, [field]: parseFloat(value) || 0 };
      }
      return i;
    }));
  };

  const removePurchaseItem = (productId: any) => {
    setPurchaseItems(purchaseItems.filter(i => String(i.productId) !== String(productId)));
  };

  const purchaseTotal = purchaseItems.reduce((acc, item) => acc + (item.quantity * item.unitPrice), 0);

  const handleCreatePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (purchaseItems.length === 0) {
      toast.error('Please add at least one item to the purchase.');
      return;
    }
    setIsSubmitting(true);
    try {
      await createPurchase({
        supplierId: purchaseForm.supplierId,
        total: purchaseTotal,
        paid: parseFloat(purchaseForm.paid) || 0,
        items: purchaseItems.map(i => ({
          productId: String(i.productId),
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          total: i.quantity * i.unitPrice
        }))
      }).unwrap();
      
      setShowAddPurchaseModal(false);
      setPurchaseForm({ supplierId: '', paid: '' });
      setPurchaseItems([]);
      toast.success('Purchase recorded & stock updated!');
    } catch (err) {
      toast.error('Failed to create purchase');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePayDue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !selectedPurchase || !payAmount) return;
    
    const amount = parseFloat(payAmount);
    if (amount <= 0 || amount > selectedPurchase.due) {
      toast.error('Invalid amount! Must be greater than 0 and less than or equal to the due balance.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await payPurchaseDue({ id: selectedPurchase.id, amount, paymentMethod }).unwrap();
      
      setPaidPurchaseRecord(result);
      setCurrentPaymentRecord({
        amount,
        paymentMethod,
        date: new Date()
      });
      
      setSelectedPurchase(null);
      setPayAmount('');
      setPaymentMethod('Cash');
      
      setShowInvoice(true);
      toast.success('Supplier payment recorded!');
    } catch (err) {
      console.error(err);
      toast.error('Failed to record payment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <AppLayout>
      <div className="no-print w-full flex h-full">
        <div className="flex-1 p-4 sm:p-8 overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-bold text-foreground">Purchases & Suppliers</h1>
          <div className="space-x-2">
            <button 
              onClick={() => setShowAddSupplierModal(true)}
              className="px-4 py-2 bg-secondary text-secondary-foreground rounded-md shadow"
            >
              Add Supplier
            </button>
            <button 
              onClick={() => setShowAddPurchaseModal(true)}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md shadow"
            >
              New Purchase
            </button>
          </div>
        </div>

        <Card>
          <CardHeader>
            <div className="flex space-x-4 border-b pb-2">
              <button 
                className={`font-semibold pb-2 border-b-2 ${viewMode === 'purchases' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`}
                onClick={() => setViewMode('purchases')}
              >
                Purchases History
              </button>
              <button 
                className={`font-semibold pb-2 border-b-2 ${viewMode === 'suppliers' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`}
                onClick={() => setViewMode('suppliers')}
              >
                Suppliers Directory
              </button>
            </div>
          </CardHeader>
          <CardContent>
            {viewMode === 'purchases' && (
              <div className="overflow-x-auto">
                {isLoadingPurchases ? <p>Loading...</p> : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b bg-muted/50">
                        <th className="py-2 px-4">Date</th>
                        <th className="py-2 px-4">Supplier</th>
                        <th className="py-2 px-4 text-right">Total</th>
                        <th className="py-2 px-4 text-right">Paid</th>
                        <th className="py-2 px-4 text-right">Due</th>
                        <th className="py-2 px-4 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {purchases?.map((p: any) => (
                        <tr key={p.id} className="border-b hover:bg-muted/30">
                          <td className="py-2 px-4">{p.createdAt ? new Date(p.createdAt).toLocaleDateString() : 'N/A'}</td>
                          <td className="py-2 px-4">{p.supplier?.name}</td>
                          <td className="py-2 px-4 text-right font-semibold">৳ {Number(p.total || 0).toFixed(2)}</td>
                          <td className="py-2 px-4 text-right text-green-600">৳ {Number(p.paid || 0).toFixed(2)}</td>
                          <td className="py-2 px-4 text-right text-red-600">৳ {Number(p.due || 0).toFixed(2)}</td>
                          <td className="py-2 px-4 text-center">
                            <span className={`px-2 py-1 text-xs rounded-full ${p.due > 0 ? 'bg-red-100 text-red-800 cursor-pointer hover:bg-red-200' : 'bg-green-100 text-green-800'}`}
                                  onClick={() => {
                                    if (p.due > 0) {
                                      setSelectedPurchase(p);
                                      setPayAmount(p.due.toString());
                                      setPaymentMethod('Cash');
                                    }
                                  }}>
                              {p.due > 0 ? 'PAY DUE' : 'COMPLETED'}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {purchases?.length === 0 && (
                        <tr><td colSpan={6} className="text-center py-4 text-muted-foreground">No purchases found.</td></tr>
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {viewMode === 'suppliers' && (
              <div className="overflow-x-auto">
                {isLoadingSuppliers ? <p>Loading...</p> : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b bg-muted/50">
                        <th className="py-2 px-4">Name</th>
                        <th className="py-2 px-4">Phone</th>
                        <th className="py-2 px-4">Address</th>
                      </tr>
                    </thead>
                    <tbody>
                      {suppliers?.map((s: any) => (
                        <tr key={s.id} className="border-b hover:bg-muted/30">
                          <td className="py-2 px-4 font-semibold">{s.name}</td>
                          <td className="py-2 px-4">{s.phone}</td>
                          <td className="py-2 px-4">{s.address || '-'}</td>
                        </tr>
                      ))}
                      {suppliers?.length === 0 && (
                        <tr><td colSpan={3} className="text-center py-4 text-muted-foreground">No suppliers found.</td></tr>
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Add Supplier Modal */}
        {showAddSupplierModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <Card className="w-full max-w-md max-h-[90vh] overflow-y-auto">
              <CardHeader>
                <CardTitle>Add New Supplier</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddSupplier} className="space-y-4">
                  <div>
                    <label className="text-sm font-medium">Name *</label>
                    <Input required value={newSupplier.name} onChange={e => setNewSupplier({...newSupplier, name: e.target.value})} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Phone *</label>
                    <Input required value={newSupplier.phone} onChange={e => setNewSupplier({...newSupplier, phone: e.target.value})} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Address (Optional)</label>
                    <Input value={newSupplier.address} onChange={e => setNewSupplier({...newSupplier, address: e.target.value})} />
                  </div>
                  <div className="flex justify-end gap-2 pt-4">
                    <button type="button" onClick={() => setShowAddSupplierModal(false)} className="px-4 py-2 border rounded-md">Cancel</button>
                    <button type="submit" className="px-4 py-2 bg-primary text-primary-foreground rounded-md">Save</button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Add Purchase Modal */}
        {showAddPurchaseModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <Card className="w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
              <CardHeader className="border-b">
                <CardTitle>Record New Purchase</CardTitle>
              </CardHeader>
              <CardContent className="flex-1 overflow-y-auto p-6 space-y-6">
                <form id="purchaseForm" onSubmit={handleCreatePurchase} className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                  <div>
                    <label className="text-sm font-medium block mb-1">Select Supplier *</label>
                    <select 
                      required
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={purchaseForm.supplierId}
                      onChange={(e) => setPurchaseForm({...purchaseForm, supplierId: e.target.value})}
                    >
                      <option value="" disabled>-- Choose Supplier --</option>
                      {suppliers?.map((s: any) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-medium block mb-1">Paid Amount (৳) *</label>
                    <Input 
                      type="number" 
                      required 
                      min="0" 
                      step="0.01" 
                      value={purchaseForm.paid} 
                      onChange={e => setPurchaseForm({...purchaseForm, paid: e.target.value})} 
                      placeholder="Enter amount paid"
                    />
                  </div>
                </form>

                <div className="border rounded-lg p-4 bg-muted/20">
                  <h3 className="font-semibold mb-3">Add Products to Purchase</h3>
                  <div className="flex gap-2 mb-4">
                    <select 
                      className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={selectedProduct}
                      onChange={(e) => setSelectedProduct(e.target.value)}
                    >
                      <option value="">-- Search & Select Product --</option>
                      {products?.map((p: any) => (
                        <option key={p.id} value={p.id}>{p.name} (Stock: {p.stock})</option>
                      ))}
                    </select>
                    <button 
                      type="button" 
                      onClick={handleAddProductToPurchase}
                      className="px-4 py-2 bg-secondary text-secondary-foreground rounded-md"
                    >
                      Add to List
                    </button>
                  </div>

                  {purchaseItems.length > 0 && (
                    <table className="w-full text-left border-collapse bg-background rounded shadow-sm border">
                      <thead>
                        <tr className="bg-muted text-sm">
                          <th className="py-2 px-3">Product Name</th>
                          <th className="py-2 px-3 w-32">Qty</th>
                          <th className="py-2 px-3 w-40">Unit Cost (৳)</th>
                          <th className="py-2 px-3 w-32 text-right">Total (৳)</th>
                          <th className="py-2 px-3 w-16 text-center"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {purchaseItems.map((item) => {
                          const p = products?.find((prod: any) => String(prod.id) === String(item.productId));
                          return (
                            <tr key={item.productId} className="border-t">
                              <td className="py-2 px-3 font-medium">{p?.name}</td>
                              <td className="py-2 px-3">
                                <Input 
                                  type="number" 
                                  min="1" 
                                  className="h-8"
                                  value={item.quantity} 
                                  onChange={e => updatePurchaseItem(item.productId, 'quantity', e.target.value)} 
                                />
                              </td>
                              <td className="py-2 px-3">
                                <Input 
                                  type="number" 
                                  min="0" 
                                  step="0.01" 
                                  className="h-8"
                                  value={item.unitPrice} 
                                  onChange={e => updatePurchaseItem(item.productId, 'unitPrice', e.target.value)} 
                                />
                              </td>
                              <td className="py-2 px-3 text-right font-semibold">
                                {(item.quantity * item.unitPrice).toFixed(2)}
                              </td>
                              <td className="py-2 px-3 text-center">
                                <button type="button" onClick={() => removePurchaseItem(item.productId)} className="text-destructive font-bold">X</button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="bg-muted/50 border-t font-bold">
                          <td colSpan={3} className="py-3 px-3 text-right">Grand Total:</td>
                          <td className="py-3 px-3 text-right text-primary">৳ {purchaseTotal.toFixed(2)}</td>
                          <td></td>
                        </tr>
                      </tfoot>
                    </table>
                  )}
                </div>
              </CardContent>
              <div className="p-4 border-t flex justify-end gap-3 bg-muted/10">
                <button type="button" onClick={() => setShowAddPurchaseModal(false)} className="px-6 py-2 border rounded-md hover:bg-background">Cancel</button>
                <button type="submit" form="purchaseForm" disabled={isSubmitting} className="px-6 py-2 bg-primary text-primary-foreground font-semibold rounded-md shadow cursor-pointer disabled:opacity-50">{isSubmitting ? 'Saving...' : 'Confirm Purchase'}</button>
              </div>
            </Card>
          </div>
        )}

        {/* Pay Supplier Due Modal */}
        {selectedPurchase && !showInvoice && (
          <div className="no-print fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <Card className="w-full max-w-md max-h-[90vh] overflow-y-auto">
              <CardHeader className="border-b pb-4">
                <CardTitle>Pay Supplier Due</CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <form onSubmit={handlePayDue} className="space-y-4">
                  <div>
                    <label className="text-sm font-medium text-muted-foreground block mb-1">Supplier</label>
                    <p className="font-semibold">{selectedPurchase.supplier?.name}</p>
                  </div>
                  <div className="flex justify-between items-center bg-red-50 p-4 rounded-md border border-red-100">
                    <span className="font-semibold text-red-700">Current Due:</span>
                    <span className="font-bold text-red-700 text-xl">৳ {selectedPurchase.due.toFixed(2)}</span>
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
                      max={selectedPurchase.due} 
                      step="0.01"
                      value={payAmount} 
                      onChange={e => setPayAmount(e.target.value)} 
                      className="text-lg font-bold text-primary"
                    />
                  </div>
                  
                  <div className="flex justify-end gap-3 pt-4 border-t mt-6">
                    <button 
                      type="button" 
                      onClick={() => setSelectedPurchase(null)} 
                      className="px-6 py-2 border rounded-md text-sm font-medium"
                    >
                      Cancel
                    </button>
                    <button 
                      type="submit" 
                      className="px-6 py-2 bg-primary text-primary-foreground rounded-md text-sm font-bold shadow"
                    >
                      Confirm Payment
                    </button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Purchase Invoice Modal */}
        {showInvoice && paidPurchaseRecord && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 overflow-y-auto">
            <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] flex flex-col">
              <div className="no-print p-4 border-b flex justify-between items-center bg-gray-50 rounded-t-lg">
                <h2 className="text-xl font-bold">Payment Receipt</h2>
                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                  <button 
                    onClick={handlePrint} 
                    className="px-4 py-2 bg-primary text-primary-foreground rounded-lg font-medium shadow-sm hover:bg-primary/90 inline-flex items-center gap-2 text-sm cursor-pointer whitespace-nowrap transition-colors"
                  >
                    Print Receipt
                  </button>
                  <button 
                    onClick={() => setShowInvoice(false)} 
                    className="px-4 py-2 border border-gray-300 bg-white hover:bg-gray-100 text-gray-700 rounded-lg font-medium text-sm cursor-pointer whitespace-nowrap transition-colors"
                  >
                    Close
                  </button>
                </div>
              </div>
              
              <div className="p-8 overflow-y-auto text-black" id="print-section">
                <div className="text-center mb-8">
                  <h1 className="text-2xl font-bold">{paidPurchaseRecord?.shop?.name || 'AL-AMIN POS'}</h1>
                  <p className="text-gray-500">SUPPLIER PAYMENT RECEIPT</p>
                </div>
                
                <div className="flex justify-between mb-8 pb-4 border-b">
                  <div>
                    <p className="text-sm text-gray-500">Paid To:</p>
                    <p className="font-bold">{paidPurchaseRecord.supplier?.name}</p>
                    {paidPurchaseRecord.supplier?.phone && <p className="text-sm text-gray-600">Phone: {paidPurchaseRecord.supplier.phone}</p>}
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-gray-500">Reference Purchase ID:</p>
                    <p className="font-bold">{paidPurchaseRecord.id}</p>
                    <p className="text-sm text-gray-600">Date: {new Date().toLocaleDateString()}</p>
                  </div>
                </div>

                <div className="mb-8">
                  <h3 className="font-bold text-lg border-b pb-2 mb-4">Current Payment Details</h3>
                  <div className="flex justify-between mb-2">
                    <span>Amount Paid:</span>
                    <span className="font-bold text-lg">৳ {Number(currentPaymentRecord?.amount || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between mb-2">
                    <span>Payment Method:</span>
                    <span>{currentPaymentRecord?.paymentMethod}</span>
                  </div>
                  <div className="flex justify-between mb-2">
                    <span>Date & Time:</span>
                    <span>{currentPaymentRecord?.date.toLocaleString()}</span>
                  </div>
                </div>

                <div className="mb-8">
                  <h3 className="font-bold text-lg border-b pb-2 mb-4">Payment History</h3>
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="bg-gray-100">
                        <th className="p-2 border-b">Date & Time</th>
                        <th className="p-2 border-b">Method</th>
                        <th className="p-2 border-b text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paidPurchaseRecord.payments?.map((payment: any) => (
                        <tr key={payment.id} className="border-b">
                          <td className="p-2">{payment.date || payment.createdAt ? new Date(payment.date || payment.createdAt).toLocaleString() : 'N/A'}</td>
                          <td className="p-2">{payment.paymentMethod}</td>
                          <td className="p-2 text-right">৳ {Number(payment.amount || 0).toFixed(2)}</td>
                        </tr>
                      ))}
                      {(!paidPurchaseRecord.payments || paidPurchaseRecord.payments.length === 0) && (
                        <tr>
                          <td colSpan={3} className="p-2 text-center text-gray-500">No previous payment history found.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                
                <div className="bg-gray-50 p-4 rounded-lg">
                  <div className="flex justify-between mb-2">
                    <span className="text-gray-600">Original Purchase Total:</span>
                    <span className="font-semibold">৳ {Number(paidPurchaseRecord.total || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between mb-2">
                    <span className="text-gray-600">Total Paid (Till Date):</span>
                    <span className="font-semibold text-green-600">৳ {Number(paidPurchaseRecord.paid || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-gray-300">
                    <span className="font-bold text-lg">Remaining Due:</span>
                    <span className="font-bold text-lg text-red-600">৳ {Number(paidPurchaseRecord.due || 0).toFixed(2)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      </div>
      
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
