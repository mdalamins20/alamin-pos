'use client';
import AppLayout from '@/components/AppLayout';

import { useState, useMemo, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { ConfirmModal } from '../../components/ui/confirm-modal';
import { RootState } from '../../store';
import { formatDateBD, formatDateTimeBD, matchesSelectedShops } from '../../lib/utils';
import { canPerform } from '../../lib/permissions';
import toast from 'react-hot-toast';
import {
  useGetPurchasesQuery,
  useGetSuppliersQuery,
  useCreateSupplierMutation,
  useUpdateSupplierMutation,
  useDeleteSupplierMutation,
  useCreatePurchaseMutation,
  useGetProductsQuery,
  useGetShopsQuery,
  useGetAuthProfileQuery,
  useGetPaymentMethodsQuery,
  usePayPurchaseDueMutation,
} from '../../store/apiSlice';

export default function PurchasesPage() {
  const [viewMode, setViewMode] = useState<'purchases' | 'suppliers'>('purchases');

  const { data: rawPurchases = [], isLoading: isLoadingPurchases } = useGetPurchasesQuery({});
  const { data: suppliers = [], isLoading: isLoadingSuppliers } = useGetSuppliersQuery({});
  const { data: products = [] } = useGetProductsQuery({});
  const { data: shops = [] } = useGetShopsQuery({});
  const { data: profile } = useGetAuthProfileQuery({});
  const { data: paymentMethodsList = [] } = useGetPaymentMethodsQuery({});
  const selectedShops = useSelector((state: RootState) => state.pos.selectedShops);

  const canDeleteSupplier = canPerform(profile, 'Purchases', 'delete');

  const purchases = useMemo(
    () => rawPurchases.filter((p: any) => matchesSelectedShops(p.shopId, selectedShops, shops.length)),
    [rawPurchases, selectedShops, shops.length]
  );

  const activePaymentMethods = useMemo(() => {
    const active = (paymentMethodsList || []).filter((pm: any) => pm.isActive !== false && pm.name);
    return active.length > 0
      ? active.map((pm: any) => String(pm.name).trim().toUpperCase())
      : ['CASH', 'BKASH', 'NAGAD', 'BANK', 'CARD'];
  }, [paymentMethodsList]);

  const [supplierSearch, setSupplierSearch] = useState('');
  const filteredSuppliers = useMemo(() => {
    const q = supplierSearch.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s: any) =>
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.phone || '').includes(supplierSearch.trim()) ||
        String(s.address || '').toLowerCase().includes(q)
    );
  }, [suppliers, supplierSearch]);

  const [createSupplier] = useCreateSupplierMutation();
  const [updateSupplier] = useUpdateSupplierMutation();
  const [deleteSupplier] = useDeleteSupplierMutation();
  const [createPurchase] = useCreatePurchaseMutation();
  const [payPurchaseDue] = usePayPurchaseDueMutation();

  const [showAddSupplierModal, setShowAddSupplierModal] = useState(false);
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);
  const [supplierToDelete, setSupplierToDelete] = useState<{ id: string; name: string } | null>(null);
  const [isDeletingSupplier, setIsDeletingSupplier] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newSupplier, setNewSupplier] = useState({ name: '', phone: '', address: '' });

  const [showAddPurchaseModal, setShowAddPurchaseModal] = useState(false);
  const [purchaseForm, setPurchaseForm] = useState({ supplierId: '', paid: '', shopId: '' });
  const [purchaseItems, setPurchaseItems] = useState<{ productId: any; quantity: number; unitPrice: number }[]>([]);
  const [selectedProduct, setSelectedProduct] = useState('');

  const [selectedPurchase, setSelectedPurchase] = useState<any>(null);
  const [payAmount, setPayAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<string>('CASH');

  const [showInvoice, setShowInvoice] = useState(false);
  const [paidPurchaseRecord, setPaidPurchaseRecord] = useState<any>(null);
  const [currentPaymentRecord, setCurrentPaymentRecord] = useState<any>(null);

  useEffect(() => {
    if (!showAddSupplierModal && !showAddPurchaseModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowAddSupplierModal(false);
        setEditingSupplierId(null);
        setShowAddPurchaseModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showAddSupplierModal, showAddPurchaseModal]);

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      if (editingSupplierId) {
        await updateSupplier({ id: editingSupplierId, ...newSupplier }).unwrap();
        toast.success('Supplier updated successfully!');
      } else {
        await createSupplier(newSupplier).unwrap();
        toast.success('Supplier added successfully!');
      }
      setShowAddSupplierModal(false);
      setEditingSupplierId(null);
      setNewSupplier({ name: '', phone: '', address: '' });
    } catch (err: any) {
      toast.error(err?.message || err?.data?.message || 'Failed to save supplier');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDeleteSupplier = async () => {
    if (!supplierToDelete) return;
    setIsDeletingSupplier(true);
    try {
      await deleteSupplier(supplierToDelete.id).unwrap();
      toast.success(`Supplier "${supplierToDelete.name}" deleted.`);
    } catch (err: any) {
      toast.error(err?.message || err?.data?.message || 'Failed to delete supplier');
    } finally {
      setIsDeletingSupplier(false);
      setSupplierToDelete(null);
    }
  };

  const handleAddProductToPurchase = () => {
    if (!selectedProduct) return;
    const prod = products.find((p: any) => String(p.id) === String(selectedProduct));
    if (!prod) return;

    const exists = purchaseItems.find((i) => String(i.productId) === String(prod.id));
    if (exists) {
      setPurchaseItems(
        purchaseItems.map((i) =>
          String(i.productId) === String(prod.id) ? { ...i, quantity: i.quantity + 1 } : i
        )
      );
    } else {
      setPurchaseItems([...purchaseItems, { productId: prod.id, quantity: 1, unitPrice: prod.purchasePrice || 0 }]);
    }
    setSelectedProduct('');
  };

  const updatePurchaseItem = (productId: any, field: string, value: string) => {
    setPurchaseItems(
      purchaseItems.map((i) =>
        String(i.productId) === String(productId) ? { ...i, [field]: parseFloat(value) || 0 } : i
      )
    );
  };

  const removePurchaseItem = (productId: any) => {
    setPurchaseItems(purchaseItems.filter((i) => String(i.productId) !== String(productId)));
  };

  const purchaseTotal = purchaseItems.reduce((acc, item) => acc + item.quantity * item.unitPrice, 0);

  const handleCreatePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (purchaseItems.length === 0) {
      toast.error('Please add at least one item to the purchase.');
      return;
    }
    const chosenShopId =
      purchaseForm.shopId ||
      (selectedShops.length === 1 ? selectedShops[0] : shops[0]?.id ? String(shops[0].id) : undefined);

    setIsSubmitting(true);
    try {
      await createPurchase({
        supplierId: purchaseForm.supplierId,
        shopId: chosenShopId,
        total: purchaseTotal,
        paid: parseFloat(purchaseForm.paid) || 0,
        items: purchaseItems.map((i) => ({
          productId: String(i.productId),
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          total: i.quantity * i.unitPrice,
        })),
      }).unwrap();

      setShowAddPurchaseModal(false);
      setPurchaseForm({ supplierId: '', paid: '', shopId: '' });
      setPurchaseItems([]);
      toast.success('Purchase recorded & stock updated!');
    } catch (err: any) {
      toast.error(err?.message || err?.data?.message || 'Failed to create purchase');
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

    const chosenMethod = paymentMethod || activePaymentMethods[0] || 'CASH';
    setIsSubmitting(true);
    try {
      const result = await payPurchaseDue({
        id: selectedPurchase.id,
        amount,
        paymentMethod: chosenMethod,
      }).unwrap();

      setPaidPurchaseRecord(result);
      setCurrentPaymentRecord({
        amount,
        paymentMethod: chosenMethod,
        date: new Date(),
      });

      setSelectedPurchase(null);
      setPayAmount('');
      setPaymentMethod(activePaymentMethods[0] || 'CASH');

      setShowInvoice(true);
      toast.success('Supplier payment recorded!');
    } catch (err: any) {
      toast.error(err?.message || err?.data?.message || 'Failed to record payment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AppLayout>
      <div className="no-print w-full flex h-full">
        <div className="flex-1 p-4 sm:p-8 overflow-y-auto">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
            <h1 className="text-3xl font-bold text-foreground">Purchases &amp; Suppliers</h1>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingSupplierId(null);
                  setNewSupplier({ name: '', phone: '', address: '' });
                  setShowAddSupplierModal(true);
                }}
                className="px-4 py-2 bg-secondary text-secondary-foreground rounded-md shadow text-sm font-medium cursor-pointer"
              >
                + Add Supplier
              </button>
              <button
                type="button"
                onClick={() => {
                  setPurchaseForm({
                    supplierId: '',
                    paid: '',
                    shopId: selectedShops.length === 1 ? selectedShops[0] : shops[0]?.id || '',
                  });
                  setShowAddPurchaseModal(true);
                }}
                className="px-4 py-2 bg-primary text-primary-foreground rounded-md shadow text-sm font-semibold cursor-pointer"
              >
                + New Purchase
              </button>
            </div>
          </div>

          <Card>
            <CardHeader>
              <div className="flex space-x-4 border-b pb-2">
                <button
                  type="button"
                  className={`font-semibold pb-2 border-b-2 cursor-pointer ${
                    viewMode === 'purchases' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'
                  }`}
                  onClick={() => setViewMode('purchases')}
                >
                  Purchases History ({purchases.length})
                </button>
                <button
                  type="button"
                  className={`font-semibold pb-2 border-b-2 cursor-pointer ${
                    viewMode === 'suppliers' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'
                  }`}
                  onClick={() => setViewMode('suppliers')}
                >
                  Suppliers Directory ({suppliers.length})
                </button>
              </div>
            </CardHeader>
            <CardContent>
              {viewMode === 'purchases' && (
                <div className="overflow-x-auto">
                  {isLoadingPurchases ? (
                    <p>Loading...</p>
                  ) : (
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b bg-muted/50">
                          <th className="py-2.5 px-4">Date</th>
                          <th className="py-2.5 px-4">Supplier</th>
                          <th className="py-2.5 px-4 text-right">Total</th>
                          <th className="py-2.5 px-4 text-right">Paid</th>
                          <th className="py-2.5 px-4 text-right">Due</th>
                          <th className="py-2.5 px-4 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {purchases.map((p: any) => (
                          <tr key={p.id} className="border-b hover:bg-muted/30">
                            <td className="py-2.5 px-4 whitespace-nowrap">{formatDateBD(p.createdAt)}</td>
                            <td className="py-2.5 px-4">{p.supplier?.name || 'Supplier'}</td>
                            <td className="py-2.5 px-4 text-right font-semibold whitespace-nowrap">
                              ৳ {Number(p.total || 0).toFixed(2)}
                            </td>
                            <td className="py-2.5 px-4 text-right text-green-600 whitespace-nowrap">
                              ৳ {Number(p.paid || 0).toFixed(2)}
                            </td>
                            <td className="py-2.5 px-4 text-right text-red-600 whitespace-nowrap">
                              ৳ {Number(p.due || 0).toFixed(2)}
                            </td>
                            <td className="py-2.5 px-4 text-center">
                              <span
                                className={`px-2.5 py-1 text-xs rounded-full font-semibold ${
                                  p.due > 0
                                    ? 'bg-red-100 text-red-800 cursor-pointer hover:bg-red-200'
                                    : 'bg-green-100 text-green-800'
                                }`}
                                onClick={() => {
                                  if (p.due > 0) {
                                    setSelectedPurchase(p);
                                    setPayAmount(String(p.due));
                                    setPaymentMethod(activePaymentMethods[0] || 'CASH');
                                  }
                                }}
                              >
                                {p.due > 0 ? 'PAY DUE' : 'COMPLETED'}
                              </span>
                            </td>
                          </tr>
                        ))}
                        {purchases.length === 0 && (
                          <tr>
                            <td colSpan={6} className="text-center py-6 text-muted-foreground">
                              No purchases found.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {viewMode === 'suppliers' && (
                <div className="space-y-4">
                  <Input
                    placeholder="Search suppliers by name, phone, or address..."
                    value={supplierSearch}
                    onChange={(e) => setSupplierSearch(e.target.value)}
                    className="max-w-md"
                  />
                  <div className="overflow-x-auto">
                    {isLoadingSuppliers ? (
                      <p>Loading...</p>
                    ) : (
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b bg-muted/50">
                            <th className="py-2.5 px-4">Name</th>
                            <th className="py-2.5 px-4">Phone</th>
                            <th className="py-2.5 px-4">Address</th>
                            <th className="py-2.5 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredSuppliers.map((s: any) => (
                            <tr key={s.id} className="border-b hover:bg-muted/30">
                              <td className="py-2.5 px-4 font-semibold">{s.name}</td>
                              <td className="py-2.5 px-4">{s.phone}</td>
                              <td className="py-2.5 px-4">{s.address || '—'}</td>
                              <td className="py-2.5 px-4 text-right space-x-3 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingSupplierId(String(s.id));
                                    setNewSupplier({ name: s.name || '', phone: s.phone || '', address: s.address || '' });
                                    setShowAddSupplierModal(true);
                                  }}
                                  className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                                >
                                  Edit
                                </button>
                                {canDeleteSupplier && (
                                  <button
                                    type="button"
                                    onClick={() => setSupplierToDelete({ id: String(s.id), name: s.name })}
                                    className="text-xs font-semibold text-destructive hover:underline cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                          {filteredSuppliers.length === 0 && (
                            <tr>
                              <td colSpan={4} className="text-center py-6 text-muted-foreground">
                                No suppliers found.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Add / Edit Supplier Modal */}
          {showAddSupplierModal && (
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
              <Card className="w-full max-w-md max-h-[90vh] overflow-y-auto">
                <CardHeader>
                  <CardTitle>{editingSupplierId ? 'Edit Supplier' : 'Add New Supplier'}</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSaveSupplier} className="space-y-4">
                    <div>
                      <label className="text-sm font-medium">Name *</label>
                      <Input required value={newSupplier.name} onChange={(e) => setNewSupplier({ ...newSupplier, name: e.target.value })} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Phone *</label>
                      <Input required value={newSupplier.phone} onChange={(e) => setNewSupplier({ ...newSupplier, phone: e.target.value })} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Address (Optional)</label>
                      <Input value={newSupplier.address} onChange={(e) => setNewSupplier({ ...newSupplier, address: e.target.value })} />
                    </div>
                    <div className="flex justify-end gap-2 pt-4 border-t">
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddSupplierModal(false);
                          setEditingSupplierId(null);
                        }}
                        className="px-4 py-2 border rounded-md text-sm cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {isSubmitting ? 'Saving...' : editingSupplierId ? 'Update' : 'Save'}
                      </button>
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
                  <form id="purchaseForm" onSubmit={handleCreatePurchase} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="text-sm font-medium block mb-1">Select Supplier *</label>
                      <select
                        required
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={purchaseForm.supplierId}
                        onChange={(e) => setPurchaseForm({ ...purchaseForm, supplierId: e.target.value })}
                      >
                        <option value="" disabled>
                          -- Choose Supplier --
                        </option>
                        {suppliers.map((s: any) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-sm font-medium block mb-1">Showroom</label>
                      <select
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={purchaseForm.shopId}
                        onChange={(e) => setPurchaseForm({ ...purchaseForm, shopId: e.target.value })}
                      >
                        {shops.map((sh: any) => (
                          <option key={sh.id} value={sh.id}>
                            {sh.name}
                          </option>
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
                        onChange={(e) => setPurchaseForm({ ...purchaseForm, paid: e.target.value })}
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
                        <option value="">-- Search &amp; Select Product --</option>
                        {products.map((p: any) => (
                          <option key={p.id} value={p.id}>
                            {p.name} (Stock: {p.stock})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleAddProductToPurchase}
                        className="px-4 py-2 bg-secondary text-secondary-foreground rounded-md text-sm cursor-pointer"
                      >
                        Add to List
                      </button>
                    </div>

                    {purchaseItems.length > 0 && (
                      <table className="w-full text-left border-collapse bg-background rounded shadow-sm border text-sm">
                        <thead>
                          <tr className="bg-muted">
                            <th className="py-2 px-3">Product Name</th>
                            <th className="py-2 px-3 w-28">Qty</th>
                            <th className="py-2 px-3 w-36">Unit Cost (৳)</th>
                            <th className="py-2 px-3 w-32 text-right">Total (৳)</th>
                            <th className="py-2 px-3 w-12 text-center"></th>
                          </tr>
                        </thead>
                        <tbody>
                          {purchaseItems.map((item) => {
                            const p = products.find((prod: any) => String(prod.id) === String(item.productId));
                            return (
                              <tr key={item.productId} className="border-t">
                                <td className="py-2 px-3 font-medium">{p?.name}</td>
                                <td className="py-2 px-3">
                                  <Input
                                    type="number"
                                    min="1"
                                    className="h-8"
                                    value={item.quantity}
                                    onChange={(e) => updatePurchaseItem(item.productId, 'quantity', e.target.value)}
                                  />
                                </td>
                                <td className="py-2 px-3">
                                  <Input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className="h-8"
                                    value={item.unitPrice}
                                    onChange={(e) => updatePurchaseItem(item.productId, 'unitPrice', e.target.value)}
                                  />
                                </td>
                                <td className="py-2 px-3 text-right font-semibold">
                                  {(item.quantity * item.unitPrice).toFixed(2)}
                                </td>
                                <td className="py-2 px-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => removePurchaseItem(item.productId)}
                                    className="text-destructive font-bold cursor-pointer"
                                  >
                                    ✕
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className="bg-muted/50 border-t font-bold">
                            <td colSpan={3} className="py-3 px-3 text-right">
                              Grand Total:
                            </td>
                            <td className="py-3 px-3 text-right text-primary">৳ {purchaseTotal.toFixed(2)}</td>
                            <td></td>
                          </tr>
                        </tfoot>
                      </table>
                    )}
                  </div>
                </CardContent>
                <div className="p-4 border-t flex justify-end gap-3 bg-muted/10">
                  <button
                    type="button"
                    onClick={() => setShowAddPurchaseModal(false)}
                    className="px-6 py-2 border rounded-md hover:bg-background text-sm cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    form="purchaseForm"
                    disabled={isSubmitting}
                    className="px-6 py-2 bg-primary text-primary-foreground font-semibold rounded-md shadow text-sm cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? 'Saving...' : 'Confirm Purchase'}
                  </button>
                </div>
              </Card>
            </div>
          )}

          {/* Pay Supplier Due Modal */}
          {selectedPurchase && !showInvoice && (
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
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
                      <span className="font-bold text-red-700 text-xl">
                        ৳ {Number(selectedPurchase.due || 0).toFixed(2)}
                      </span>
                    </div>

                    <div>
                      <label className="text-sm font-medium block mb-1">Payment Method</label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      >
                        {activePaymentMethods.map((pm: string) => (
                          <option key={pm} value={pm}>
                            {pm}
                          </option>
                        ))}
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
                        onChange={(e) => setPayAmount(e.target.value)}
                        className="text-lg font-bold text-primary"
                      />
                    </div>

                    <div className="flex justify-end gap-3 pt-4 border-t mt-6">
                      <button
                        type="button"
                        onClick={() => setSelectedPurchase(null)}
                        className="px-6 py-2 border rounded-md text-sm font-medium cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="px-6 py-2 bg-primary text-primary-foreground rounded-md text-sm font-bold shadow cursor-pointer disabled:opacity-50"
                      >
                        {isSubmitting ? 'Processing...' : 'Confirm Payment'}
                      </button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            </div>
          )}

          <ConfirmModal
            isOpen={Boolean(supplierToDelete)}
            title="Delete Supplier?"
            message={`Are you sure you want to delete supplier "${supplierToDelete?.name}"? Existing purchase history will remain intact.`}
            confirmText="Delete Supplier"
            isLoading={isDeletingSupplier}
            onConfirm={handleConfirmDeleteSupplier}
            onCancel={() => setSupplierToDelete(null)}
          />
        </div>
      </div>

      {/* Supplier Payment Receipt Modal (Outside .no-print so Print works cleanly!) */}
      {showInvoice && paidPurchaseRecord && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] flex flex-col">
            <div className="no-print p-4 border-b flex justify-between items-center bg-gray-50 rounded-t-lg">
              <h2 className="text-xl font-bold">Payment Receipt</h2>
              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 bg-primary text-primary-foreground rounded-lg font-medium shadow-sm hover:bg-primary/90 text-sm cursor-pointer"
                >
                  Print Receipt
                </button>
                <button
                  type="button"
                  onClick={() => setShowInvoice(false)}
                  className="px-4 py-2 border border-gray-300 bg-white hover:bg-gray-100 text-gray-700 rounded-lg font-medium text-sm cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="p-8 overflow-y-auto text-black" id="print-section">
              <div className="text-center mb-8">
                <h1 className="text-2xl font-bold">{paidPurchaseRecord?.shop?.name || shops[0]?.name || 'AL-AMIN POS'}</h1>
                <p className="text-gray-500">SUPPLIER PAYMENT RECEIPT</p>
              </div>

              <div className="flex justify-between mb-8 pb-4 border-b">
                <div>
                  <p className="text-sm text-gray-500">Paid To:</p>
                  <p className="font-bold">{paidPurchaseRecord.supplier?.name}</p>
                  {paidPurchaseRecord.supplier?.phone && (
                    <p className="text-sm text-gray-600">Phone: {paidPurchaseRecord.supplier.phone}</p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-sm text-gray-500">Reference Purchase ID:</p>
                  <p className="font-bold">{paidPurchaseRecord.id}</p>
                  <p className="text-sm text-gray-600">Date: {formatDateBD(new Date())}</p>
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
                  <span>Date &amp; Time:</span>
                  <span>{formatDateTimeBD(currentPaymentRecord?.date)}</span>
                </div>
              </div>

              <div className="mb-8">
                <h3 className="font-bold text-lg border-b pb-2 mb-4">Payment History</h3>
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="p-2 border-b">Date &amp; Time</th>
                      <th className="p-2 border-b">Method</th>
                      <th className="p-2 border-b text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paidPurchaseRecord.payments?.map((payment: any) => (
                      <tr key={payment.id} className="border-b">
                        <td className="p-2">{formatDateTimeBD(payment.date || payment.createdAt)}</td>
                        <td className="p-2">{payment.paymentMethod}</td>
                        <td className="p-2 text-right">৳ {Number(payment.amount || 0).toFixed(2)}</td>
                      </tr>
                    ))}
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

      <style
        dangerouslySetInnerHTML={{
          __html: `
        @media print {
          body * { visibility: hidden; }
          #print-section, #print-section * { visibility: visible; }
          #print-section { position: absolute; left: 0; top: 0; width: 100%; padding: 20px; }
          .no-print { display: none !important; }
        }
      `,
        }}
      />
    </AppLayout>
  );
}
