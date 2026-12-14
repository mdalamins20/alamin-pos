'use client';
import AppLayout from '@/components/AppLayout';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { ConfirmModal } from '../../components/ui/confirm-modal';
import { canPerform } from '../../lib/permissions';
import {
  useGetExpensesQuery,
  useCreateExpenseMutation,
  useDeleteExpenseMutation,
  useGetShopsQuery,
  useGetAuthProfileQuery,
} from '../../store/apiSlice';
import toast from 'react-hot-toast';

export default function ExpensesPage() {
  const { data: expenses, isLoading } = useGetExpensesQuery();
  const { data: shops } = useGetShopsQuery({});
  const { data: profile } = useGetAuthProfileQuery({});
  const [createExpense] = useCreateExpenseMutation();
  const [deleteExpense] = useDeleteExpenseMutation();

  const canDeleteExpense = canPerform(profile, 'Expenses', 'delete');

  const [showAddModal, setShowAddModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [newExpense, setNewExpense] = useState({ title: '', amount: '', description: '', shopId: '' });
  const [search, setSearch] = useState('');
  const [selectedShops, setSelectedShops] = useState<number[]>([]);
  const [expenseToDelete, setExpenseToDelete] = useState<{ id: any; title: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('selectedShops');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setSelectedShops(parsed);
      } catch (e) {}
    }
  }, []);

  const handleOpenModal = () => {
    setNewExpense({ 
      title: '', 
      amount: '', 
      description: '', 
      shopId: selectedShops.length === 1 ? String(selectedShops[0]) : '' 
    });
    setShowAddModal(true);
  };

  const filteredExpenses = expenses?.filter((e: any) => 
    e.title.toLowerCase().includes(search.toLowerCase()) || 
    (e.description && e.description.toLowerCase().includes(search.toLowerCase()))
  ) || [];

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    try {
      await createExpense({
        title: newExpense.title,
        amount: parseFloat(newExpense.amount) || 0,
        description: newExpense.description,
        shopId: newExpense.shopId ? String(newExpense.shopId) : undefined
      }).unwrap();
      setShowAddModal(false);
      setNewExpense({ title: '', amount: '', description: '', shopId: '' });
      toast.success('Expense added successfully');
    } catch (err) {
      toast.error('Failed to add expense');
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
    } catch (err) {
      toast.error('Failed to delete expense');
    } finally {
      setIsDeleting(false);
      setExpenseToDelete(null);
    }
  };

  return (
    <AppLayout>
      <div className="flex-1 p-4 sm:p-8 overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-bold text-foreground">Expenses</h1>
          <button 
            onClick={handleOpenModal}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-md shadow hover:bg-primary/90"
          >
            Add New Expense
          </button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Expense History</CardTitle>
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
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b bg-muted/50">
                      <th className="py-3 px-4 font-semibold">Date</th>
                      <th className="py-3 px-4 font-semibold">Title</th>
                      <th className="py-3 px-4 font-semibold">Description</th>
                      <th className="py-3 px-4 font-semibold">Shop</th>
                      <th className="py-3 px-4 font-semibold text-right">Amount</th>
                      <th className="py-3 px-4 font-semibold text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredExpenses.map((exp: any) => (
                      <tr key={exp.id} className="border-b hover:bg-muted/30">
                        <td className="py-3 px-4 text-sm">
                          {exp.date || exp.createdAt ? new Date(exp.date || exp.createdAt).toLocaleDateString() : 'N/A'}
                        </td>
                        <td className="py-3 px-4 font-medium">{exp.title}</td>
                        <td className="py-3 px-4 text-muted-foreground text-sm">{exp.description || '-'}</td>
                        <td className="py-3 px-4 text-sm">
                          {exp.shop?.name || shops?.find((s: any) => String(s.id) === String(exp.shopId))?.name || 'Default'}
                        </td>
                        <td className="py-3 px-4 font-bold text-right text-destructive">৳ {Number(exp.amount || 0).toFixed(2)}</td>
                        <td className="py-3 px-4 text-center">
                          {canDeleteExpense ? (
                            <button 
                              onClick={() => setExpenseToDelete({ id: exp.id, title: exp.title })}
                              className="text-xs text-destructive hover:underline px-2 py-1 cursor-pointer"
                            >
                              Delete
                            </button>
                          ) : (
                            <span className="text-xs text-muted-foreground">View Only</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {showAddModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <Card className="w-full max-w-md max-h-[90vh] overflow-y-auto shadow-lg animate-in fade-in zoom-in-95 duration-200">
              <CardHeader>
                <CardTitle>Record New Expense</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddExpense} className="space-y-4">
                  <div>
                    <label className="text-sm font-medium">Expense Title / Category *</label>
                    <Input required placeholder="e.g. Electricity Bill, Tea, Showroom Rent" value={newExpense.title} onChange={e => setNewExpense({...newExpense, title: e.target.value})} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Amount (৳) *</label>
                    <Input type="number" required min="0" step="0.01" value={newExpense.amount} onChange={e => setNewExpense({...newExpense, amount: e.target.value})} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Description (Optional)</label>
                    <Input placeholder="Additional details..." value={newExpense.description} onChange={e => setNewExpense({...newExpense, description: e.target.value})} />
                  </div>
                  {selectedShops.length !== 1 && (
                    <div>
                      <label className="text-sm font-medium">Select Shop (Optional)</label>
                      <select 
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm mt-1"
                        value={newExpense.shopId}
                        onChange={(e) => setNewExpense({...newExpense, shopId: e.target.value})}
                      >
                        <option value="">Default / Main Shop</option>
                        {shops?.map((s: any) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="flex justify-end gap-3 pt-4 border-t">
                    <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 border rounded-md hover:bg-muted transition-colors">Cancel</button>
                    <button type="submit" disabled={isSaving} className="px-4 py-2 bg-primary text-primary-foreground font-semibold rounded-md shadow hover:bg-primary/90 transition-colors cursor-pointer disabled:opacity-50">
                      {isSaving ? 'Saving...' : 'Save Expense'}
                    </button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
      <ConfirmModal
          isOpen={!!expenseToDelete}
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