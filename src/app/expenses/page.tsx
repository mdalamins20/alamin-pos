'use client';
import AppLayout from '@/components/AppLayout';

import { useState, useMemo, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { ConfirmModal } from '../../components/ui/confirm-modal';
import { RootState } from '../../store';
import { canPerform } from '../../lib/permissions';
import { formatDateBD, matchesSelectedShops } from '../../lib/utils';
import {
  useGetExpensesQuery,
  useCreateExpenseMutation,
  useUpdateExpenseMutation,
  useDeleteExpenseMutation,
  useGetShopsQuery,
  useGetAuthProfileQuery,
} from '../../store/apiSlice';
import toast from 'react-hot-toast';

export default function ExpensesPage() {
  const { data: rawExpenses = [], isLoading } = useGetExpensesQuery();
  const { data: shops = [] } = useGetShopsQuery({});
  const { data: profile } = useGetAuthProfileQuery({});
  const selectedShops = useSelector((state: RootState) => state.pos.selectedShops);
  const [createExpense] = useCreateExpenseMutation();
  const [updateExpense] = useUpdateExpenseMutation();
  const [deleteExpense] = useDeleteExpenseMutation();

  const canDeleteExpense = canPerform(profile, 'Expenses', 'delete');

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState({ title: '', amount: '', description: '', shopId: '', date: '' });
  const [search, setSearch] = useState('');
  const [expenseToDelete, setExpenseToDelete] = useState<{ id: any; title: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!showModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showModal]);

  const defaultShopId = useMemo(() => {
    if (selectedShops.length === 1) return String(selectedShops[0]);
    if (profile?.shopId) return String(profile.shopId);
    return shops[0]?.id ? String(shops[0].id) : '';
  }, [selectedShops, profile?.shopId, shops]);

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rawExpenses.filter((e: any) => {
      if (!matchesSelectedShops(e.shopId, selectedShops, shops.length)) return false;
      if (!q) return true;
      return (
        String(e.title || '').toLowerCase().includes(q) ||
        String(e.description || '').toLowerCase().includes(q)
      );
    });
  }, [rawExpenses, selectedShops, shops.length, search]);

  const totalFilteredExpenses = useMemo(
    () => filteredExpenses.reduce((sum: number, e: any) => sum + (Number(e.amount) || 0), 0),
    [filteredExpenses]
  );

  const handleOpenAddModal = () => {
    setEditingId(null);
    setForm({
      title: '',
      amount: '',
      description: '',
      shopId: defaultShopId,
      date: new Date().toISOString().slice(0, 10),
    });
    setShowModal(true);
  };

  const handleOpenEditModal = (exp: any) => {
    setEditingId(String(exp.id));
    const parsedDate = exp.date || exp.createdAt;
    const dObj = parsedDate ? new Date(parsedDate) : new Date();
    const ymd = !isNaN(dObj.getTime()) ? dObj.toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
    setForm({
      title: exp.title || '',
      amount: String(exp.amount ?? ''),
      description: exp.description || '',
      shopId: exp.shopId ? String(exp.shopId) : defaultShopId,
      date: ymd,
    });
    setShowModal(true);
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    const amt = parseFloat(form.amount);
    if (isNaN(amt) || amt < 0) {
      toast.error('Please enter a valid non-negative expense amount.');
      return;
    }

    const chosenShopId = form.shopId || defaultShopId || undefined;
    const chosenShop = shops.find((s: any) => String(s.id) === String(chosenShopId));
    const payload = {
      title: form.title.trim(),
      amount: amt,
      description: form.description.trim(),
      shopId: chosenShopId,
      shopName: chosenShop?.name || '',
      date: form.date ? new Date(`${form.date}T12:00:00`).toISOString() : new Date().toISOString(),
    };

    setIsSaving(true);
    try {
      if (editingId) {
        await updateExpense({ id: editingId, ...payload }).unwrap();
        toast.success('Expense updated successfully!');
      } else {
        await createExpense(payload).unwrap();
        toast.success('Expense recorded successfully!');
      }
      setShowModal(false);
      setEditingId(null);
    } catch (err: any) {
      toast.error(err?.message || err?.data?.message || 'Failed to save expense');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!expenseToDelete) return;
    setIsDeleting(true);
    try {
      await deleteExpense(expenseToDelete.id).unwrap();
      toast.success('Expense deleted successfully');
    } catch (err: any) {
      toast.error(err?.message || err?.data?.message || 'Failed to delete expense');
    } finally {
      setIsDeleting(false);
      setExpenseToDelete(null);
    }
  };

  return (
    <AppLayout>
      <div className="flex-1 p-4 sm:p-8 overflow-y-auto space-y-6">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <h1 className="text-3xl font-bold text-foreground">Expenses</h1>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-md shadow hover:bg-primary/90 font-semibold text-sm cursor-pointer"
          >
            + Add New Expense
          </button>
        </div>

        {/* Total Expenses Summary Banner */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Card className="border-destructive/25 bg-destructive/5">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">Total Filtered Expenses</p>
                <p className="text-2xl font-extrabold text-destructive mt-1">
                  ৳ {totalFilteredExpenses.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>
              <span className="text-xs font-semibold bg-white border border-destructive/20 text-destructive px-3 py-1 rounded-full">
                {filteredExpenses.length} record(s)
              </span>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">Average per Entry</p>
                <p className="text-2xl font-bold text-foreground mt-1">
                  ৳{' '}
                  {(filteredExpenses.length > 0 ? totalFilteredExpenses / filteredExpenses.length : 0).toLocaleString(
                    undefined,
                    { minimumFractionDigits: 2, maximumFractionDigits: 2 }
                  )}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Expense History ({filteredExpenses.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <Input
              type="text"
              placeholder="Search expenses by title or description..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="mb-4 max-w-md"
            />
            {isLoading ? (
              <p>Loading expenses...</p>
            ) : filteredExpenses.length === 0 ? (
              <p className="text-muted-foreground py-4 text-center">No expenses recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b bg-muted/50">
                      <th className="py-3 px-4 font-semibold">Date</th>
                      <th className="py-3 px-4 font-semibold">Title</th>
                      <th className="py-3 px-4 font-semibold">Description</th>
                      <th className="py-3 px-4 font-semibold">Showroom</th>
                      <th className="py-3 px-4 font-semibold text-right">Amount</th>
                      <th className="py-3 px-4 font-semibold text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredExpenses.map((exp: any) => {
                      const shopLabel =
                        exp.shop?.name ||
                        exp.shopName ||
                        shops.find((s: any) => String(s.id) === String(exp.shopId))?.name ||
                        shops[0]?.name ||
                        'Main Showroom';
                      return (
                        <tr key={exp.id} className="border-b hover:bg-muted/30">
                          <td className="py-3 px-4 whitespace-nowrap">{formatDateBD(exp.date || exp.createdAt)}</td>
                          <td className="py-3 px-4 font-medium">{exp.title}</td>
                          <td className="py-3 px-4 text-muted-foreground">{exp.description || '—'}</td>
                          <td className="py-3 px-4">{shopLabel}</td>
                          <td className="py-3 px-4 font-bold text-right text-destructive whitespace-nowrap">
                            ৳ {Number(exp.amount || 0).toFixed(2)}
                          </td>
                          <td className="py-3 px-4 text-center space-x-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(exp)}
                              className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                            >
                              Edit
                            </button>
                            {canDeleteExpense && (
                              <button
                                type="button"
                                onClick={() => setExpenseToDelete({ id: exp.id, title: exp.title })}
                                className="text-xs font-semibold text-destructive hover:underline cursor-pointer"
                              >
                                Delete
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {showModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <Card className="w-full max-w-md max-h-[90vh] overflow-y-auto shadow-lg">
              <CardHeader>
                <CardTitle>{editingId ? 'Edit Expense' : 'Record New Expense'}</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveExpense} className="space-y-4">
                  <div>
                    <label className="text-sm font-medium">Expense Title / Category *</label>
                    <Input
                      required
                      placeholder="e.g. Electricity Bill, Transport, Showroom Rent"
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-sm font-medium">Amount (৳) *</label>
                      <Input
                        type="number"
                        required
                        min="0"
                        step="0.01"
                        value={form.amount}
                        onChange={(e) => setForm({ ...form, amount: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Date</label>
                      <Input
                        type="date"
                        value={form.date}
                        onChange={(e) => setForm({ ...form, date: e.target.value })}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-medium">Description (Optional)</label>
                    <Input
                      placeholder="Additional details..."
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Showroom</label>
                    <select
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm mt-1"
                      value={form.shopId}
                      onChange={(e) => setForm({ ...form, shopId: e.target.value })}
                    >
                      {shops.map((s: any) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex justify-end gap-3 pt-4 border-t">
                    <button
                      type="button"
                      onClick={() => setShowModal(false)}
                      className="px-4 py-2 border rounded-md hover:bg-muted text-sm cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="px-4 py-2 bg-primary text-primary-foreground font-semibold rounded-md shadow hover:bg-primary/90 text-sm cursor-pointer disabled:opacity-50"
                    >
                      {isSaving ? 'Saving...' : editingId ? 'Update Expense' : 'Save Expense'}
                    </button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
      <ConfirmModal
        isOpen={Boolean(expenseToDelete)}
        title="Delete Expense"
        message={`Are you sure you want to delete the expense "${expenseToDelete?.title}"? This action cannot be undone.`}
        confirmText="Delete Expense"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setExpenseToDelete(null)}
      />
    </AppLayout>
  );
}
